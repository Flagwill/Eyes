// Run the same QML scene with either renderer build. GPU timestamps include
// vector drawing, MSAA resolves, SMAA and final Qt Quick composition.
#include <QElapsedTimer>
#include <QGuiApplication>
#include <QJsonDocument>
#include <QJsonObject>
#include <QQuickGraphicsConfiguration>
#include <QQuickView>
#include <QQmlError>
#include <QSGRendererInterface>
#include <QTimer>
#include <private/qrhi_p.h>
#include <algorithm>
#include <cstdio>
#include <mutex>
#include <numeric>
#include <vector>

#ifdef Q_OS_LINUX
#include <QDir>
#include <QFile>
#include <QSet>
#include <pthread.h>
#include <sys/resource.h>

static double cpuMs(clockid_t id)
{
    timespec t{};
    clock_gettime(id, &t);
    return t.tv_sec * 1000.0 + t.tv_nsec / 1e6;
}

struct Counters {
    double cpu, gui, render;
    long voluntary;
    QHash<QByteArray, qint64> drm;

    void read(clockid_t guiClock)
    {
        cpu = cpuMs(CLOCK_PROCESS_CPUTIME_ID);
        gui = cpuMs(guiClock);
        render = cpuMs(CLOCK_THREAD_CPUTIME_ID);
        rusage usage{};
        getrusage(RUSAGE_SELF, &usage);
        voluntary = usage.ru_nvcsw;

        // Several duplicate fds can refer to a single amdgpu client.
        QDir dir("/proc/self/fdinfo");
        QSet<QByteArray> clients;
        for (const auto &entry : dir.entryList(QDir::Files)) {
            QFile file(dir.filePath(entry));
            if (!file.open(QIODevice::ReadOnly)) continue;
            const auto data = file.readAll();
            if (!data.contains("amdgpu")) continue;
            QHash<QByteArray, QByteArray> fields;
            for (const auto &line : data.split('\n')) {
                const auto i = line.indexOf(':');
                if (i > 0) fields.insert(line.left(i), line.mid(i + 1).simplified());
            }
            if (!fields.contains("drm-client-id")) continue;
            const auto client = fields["drm-pdev"] + '/' + fields["drm-client-id"];
            if (clients.contains(client)) continue;
            clients.insert(client);
            for (const auto key : {"drm-engine-gfx", "drm-engine-compute",
                                   "drm-resident-vram", "drm-resident-gtt", "drm-total-vram"}) {
                if (fields.contains(key))
                    drm[key] += fields[key].split(' ').first().toLongLong();
            }
        }
    }
};
#endif

int main(int argc, char **argv)
{
    QGuiApplication app(argc, argv);
    if (argc < 2 || argc > 3) {
        std::fprintf(stderr, "Usage: eyes-render-benchmark scene.qml [editing|running|idle|reduced|empty]\n");
        return 1;
    }
    std::mutex mutex;
    std::vector<double> gpuTimes;
    QElapsedTimer clock;
    clock.start();
    int frames = 0;
    qint64 first = 0, last = 0;
    QString device;
    int duration = qEnvironmentVariableIntValue("EYES_BENCH_MS");
    if (duration <= 0) duration = 12000;
#ifdef Q_OS_LINUX
    Counters start{}, end{};
    clockid_t guiClock;
    if (pthread_getcpuclockid(pthread_self(), &guiClock)) return 1;
#endif
    // Keep callback state alive until the view has joined its render thread.
    QQuickView view;
    QQuickGraphicsConfiguration config;
    config.setTimestamps(true);
    view.setGraphicsConfiguration(config);
    view.setFlags(Qt::Window | Qt::FramelessWindowHint);
    view.setResizeMode(QQuickView::SizeViewToRootObject);
    view.setSource(QUrl::fromLocalFile(QString::fromLocal8Bit(argv[1])));
    if (view.status() == QQuickView::Error) {
        for (const auto &error : view.errors())
            std::fprintf(stderr, "%s\n", qPrintable(error.toString()));
        return 1;
    }

    const auto timingConnection = QObject::connect(&view, &QQuickWindow::afterRendering, &view, [&] {
        const auto now = clock.elapsed();
        if (now < 2000)
            return;
        auto *ri = view.rendererInterface();
        auto *rhi = static_cast<QRhi *>(ri->getResource(&view, QSGRendererInterface::RhiResource));
        auto *swapchain = static_cast<QRhiSwapChain *>(ri->getResource(&view, QSGRendererInterface::RhiSwapchainResource));
        if (!rhi || !swapchain)
            return;
        std::lock_guard lock(mutex);
        device = QString::fromUtf8(rhi->driverInfo().deviceName);
        if (first && last - first >= duration) return;
        if (!first) {
            first = now;
#ifdef Q_OS_LINUX
            start.read(guiClock);
#endif
        }
        last = now;
        frames++;
        const double gpuMs = swapchain->currentFrameCommandBuffer()->lastCompletedGpuTime() * 1000;
        if (gpuMs > 0) gpuTimes.push_back(gpuMs);
        if (last - first >= duration) {
#ifdef Q_OS_LINUX
            end.read(guiClock);
#endif
            QMetaObject::invokeMethod(&app, "quit", Qt::QueuedConnection);
        }
    }, Qt::DirectConnection);
    QTimer::singleShot(duration + 10000, &app, &QCoreApplication::quit);
    view.show();
    app.exec();
    QObject::disconnect(timingConnection);
    std::lock_guard lock(mutex);
    if (gpuTimes.empty()) {
        std::fprintf(stderr, "No GPU timestamps available; no GPU result reported.\n");
        return 2;
    }
    std::sort(gpuTimes.begin(), gpuTimes.end());
    if (last - first < duration) {
        std::fprintf(stderr, "Incomplete measurement window.\n");
        return 3;
    }
    QJsonObject result {
        {"state", argc == 3 ? argv[2] : "editing"},
        {"device", device}, {"frames", frames}, {"gpu_samples", int(gpuTimes.size())},
        {"width", view.width()}, {"height", view.height()}, {"dpr", view.devicePixelRatio()},
        {"fps", 1000.0 * (frames - 1) / std::max<qint64>(1, last - first)},
        {"gpu_mean_ms", std::accumulate(gpuTimes.begin(), gpuTimes.end(), 0.0) / gpuTimes.size()},
        {"gpu_median_ms", gpuTimes[gpuTimes.size() / 2]},
        {"gpu_p95_ms", gpuTimes[gpuTimes.size() * 95 / 100]}
    };
#ifdef Q_OS_LINUX
    const double intervals = frames - 1;
    result["cpu_ms"] = (end.cpu - start.cpu) / intervals;
    result["main_ms"] = (end.gui - start.gui) / intervals;
    result["render_ms"] = (end.render - start.render) / intervals;
    result["voluntary_per_s"] = (end.voluntary - start.voluntary) * 1000.0 / (last - first);
    if (end.drm.contains("drm-engine-gfx") && start.drm.contains("drm-engine-gfx")) {
        for (const auto key : {"drm-engine-gfx", "drm-engine-compute"})
            if (end.drm.contains(key) && start.drm.contains(key))
                result[QString::fromLatin1(key) + "_ms"] = (end.drm[key] - start.drm[key]) / 1e6 / intervals;
        for (const auto key : {"drm-resident-vram", "drm-resident-gtt", "drm-total-vram"})
            if (end.drm.contains(key))
                result[QString::fromLatin1(key) + "_mib"] = end.drm[key] / 1024.0;
    }
#endif
    std::puts(QJsonDocument(result).toJson(QJsonDocument::Compact).constData());
}
