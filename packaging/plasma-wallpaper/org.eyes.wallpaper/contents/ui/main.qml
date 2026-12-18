import QtQuick
import QtQuick.Effects
import QtWebSockets
import org.kde.plasma.plasmoid
import org.kde.plasma.wallpapers.image as Wallpaper
import "eyes-core.js" as EyeCore

WallpaperItem {
    id: root

    readonly property string bridgeUrl: "ws://127.0.0.1:38271/"
    property bool shown: false
    property real reveal: shown ? 1 : 0
    property var simulation: EyeCore.EyesCore.createSimulation({
        "immersive": true,
        "reducedMotion": false
    })
    readonly property string wallpaperSource: String(
        root.configuration.Image || ""
    )
    // The backdrop is resolved exactly like Plasma's own image wallpaper
    // (MediaProxy picks the light or dark variant and the resolution for this
    // output), so the picture under the frost is the picture it replaced.
    // Only day/night wallpapers blend two images through DayNightWallpaper.
    readonly property bool wallpaperDayNight:
        mediaProxy.backgroundType === Wallpaper.BackgroundType.DayNight
    readonly property var wallpaperSnapshot: wallpaperResolver.snapshot
    readonly property url wallpaperBottomSource: wallpaperDayNight
        ? String(wallpaperSnapshot ? wallpaperSnapshot.bottom : "")
        : mediaProxy.modelImage
    readonly property url wallpaperTopSource: wallpaperDayNight
        ? String(wallpaperSnapshot ? wallpaperSnapshot.top : "")
        : ""
    readonly property real wallpaperBlendFactor: {
        var value = wallpaperDayNight && wallpaperSnapshot
            ? Number(wallpaperSnapshot.blendFactor) : 0;
        return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
    }
    onWallpaperBlendFactorChanged: Qt.callLater(frostCache.scheduleUpdate)
    readonly property color wallpaperColor: String(
        root.configuration.Color || "#d8d2df"
    )
    readonly property int wallpaperFillMode: {
        var mode = Number(root.configuration.FillMode);
        if (mode === 0) return Image.Stretch;
        if (mode === 1) return Image.PreserveAspectFit;
        if (mode === 3) return Image.Tile;
        if (mode === 4) return Image.TileVertically;
        if (mode === 5) return Image.TileHorizontally;
        if (mode === 6) return Image.Pad;
        return Image.PreserveAspectCrop;
    }
    property var frameSamples: []
    property real performanceSince: 0

    Component.onCompleted: console.info("Eyes GPU wallpaper loaded", Screen.name)

    // Hidden to shown: the eyes open from closed lids (see getWakeEnvelope).
    // The sequence waits, eyes shut, until the frosted glass has been rendered
    // once: that first blur is the heaviest frame and must not hit mid-motion.
    property bool frostSettled: false
    readonly property bool backdropLoading: wallpaperDayNight
        ? wallpaperDayNightBottom.status === Wallpaper.TransientImage.Loading
        : wallpaperBottomImage.status === Image.Loading
    onShownChanged: {
        if (!shown) return;
        frostSettled = false;
        simulation.wake();
        if (!backdropLoading) frostSettleTimer.restart();
    }

    Timer {
        id: frostSettleTimer
        interval: 160
        onTriggered: root.frostSettled = true
    }

    Behavior on reveal {
        NumberAnimation {
            duration: 760
            easing.type: Easing.OutCubic
        }
    }

    Rectangle {
        anchors.fill: parent
        color: root.wallpaperColor
    }

    Wallpaper.MediaProxy {
        id: mediaProxy
        source: root.wallpaperSource
        targetSize: Qt.size(
            Math.max(1, Math.round(Screen.width * Screen.devicePixelRatio)),
            Math.max(1, Math.round(Screen.height * Screen.devicePixelRatio)))
    }

    Wallpaper.DayNightWallpaper {
        id: wallpaperResolver
        source: root.wallpaperDayNight ? root.wallpaperSource : ""
    }

    Item {
        id: wallpaperSurface
        anchors.fill: parent

        // Ordinary wallpapers: a file URL from MediaProxy, loaded synchronously
        // on purpose. Plasma destroys the previous wallpaper before painting
        // this one and the screen behind it is black, so a picture that arrives
        // a few frames late shows up as a flash of fallback color.
        Image {
            id: wallpaperBottomImage
            anchors.fill: parent
            visible: !root.wallpaperDayNight
            source: root.wallpaperDayNight ? "" : root.wallpaperBottomSource
            fillMode: root.wallpaperFillMode
            asynchronous: false
            autoTransform: true
            cache: false
        }

        // Day/night wallpapers: image:// URLs need Plasma's image provider.
        Wallpaper.TransientImage {
            id: wallpaperDayNightBottom
            anchors.fill: parent
            visible: root.wallpaperDayNight
            source: root.wallpaperDayNight ? root.wallpaperBottomSource : ""
            fillMode: root.wallpaperFillMode
        }

        Wallpaper.TransientImage {
            id: wallpaperTopImage
            anchors.fill: parent
            source: root.wallpaperTopSource
            fillMode: root.wallpaperFillMode
            visible: root.wallpaperBlendFactor > 0
            opacity: root.wallpaperBlendFactor
        }
    }

    Item {
        id: material
        anchors.fill: parent
        opacity: root.reveal

        Item {
            id: frostSource
            anchors.fill: parent
            MultiEffect {
                anchors.fill: parent
                source: wallpaperSurface
                autoPaddingEnabled: false
                blurEnabled: true
                blur: 1.0
                blurMax: 64
                blurMultiplier: 1.0
            }
        }

        ShaderEffectSource {
            id: frostCache
            anchors.fill: parent
            sourceItem: frostSource
            hideSource: true
            live: false
            onWidthChanged: scheduleUpdate()
            onHeightChanged: scheduleUpdate()
        }
    }

    Connections {
        target: wallpaperBottomImage
        function onStatusChanged() {
            if (wallpaperBottomImage.status === Image.Ready)
                frostCache.scheduleUpdate();
            if (root.shown && !root.frostSettled && !root.backdropLoading)
                frostSettleTimer.restart();
        }
    }

    Connections {
        target: wallpaperDayNightBottom
        function onStatusChanged() {
            if (wallpaperDayNightBottom.status === Wallpaper.TransientImage.Ready)
                frostCache.scheduleUpdate();
            if (root.shown && !root.frostSettled && !root.backdropLoading)
                frostSettleTimer.restart();
        }
    }

    Connections {
        target: wallpaperTopImage
        function onStatusChanged() {
            if (wallpaperTopImage.status === Wallpaper.TransientImage.Ready)
                frostCache.scheduleUpdate();
        }
    }

    Connections {
        target: wallpaperResolver
        function onSnapshotChanged() {
            Qt.callLater(frostCache.scheduleUpdate);
        }
    }

    Loader {
        id: eyeScene
        anchors.fill: parent
        active: root.reveal > 0.001
        opacity: root.reveal
        sourceComponent: RiveEyeScene {
            simulation: root.simulation
            wallpaper: frostCache
            holdWake: !root.frostSettled
            Component.onCompleted: {
                root.resizeEngine();
                advance(0);
            }
            onLoadedChanged: if (loaded) console.info("Eyes Rive wallpaper loaded", Screen.name,
                "dpr=" + renderPixelRatio)
        }
        onWidthChanged: root.resizeEngine()
        onHeightChanged: root.resizeEngine()
    }

    AnimationClock {
        id: animationTimer
        running: root.reveal > 0.001
        framesPerSecond: Number(root.configuration.AnimationFps) || 60
        onAdvance: function(delta) {
            if (eyeScene.item) eyeScene.item.advance(delta);
            if (root.configuration.DebugPerformance) root.recordFrame(delta);
        }
    }

    Connections {
        target: animationTimer
        function onRunningChanged() {
            root.frameSamples = [];
            root.performanceSince = 0;
        }
    }

    function recordFrame(delta) {
        var now = Date.now();
        if (performanceSince === 0) performanceSince = now;
        frameSamples.push(delta * 1000);
        if (now - performanceSince < 5000) return;
        var samples = frameSamples.slice().sort(function(a, b) { return a - b; });
        console.info("EYES_PERF GPU screen=" + Screen.name +
            " fps=" + (1000 * samples.length / (now - performanceSince)).toFixed(1) +
            " p95_ms=" + samples[Math.floor(samples.length * 0.95)].toFixed(1));
        frameSamples = [];
        performanceSince = now;
    }

    WebSocket {
        id: bridgeSocket
        // Let the URL settle before activating. Activating declaratively can
        // race the URL initializer in a long-lived Plasma QML engine and leave
        // the client permanently disconnected while the wallpaper itself loads.
        active: false
        url: root.bridgeUrl + "?screen=" + encodeURIComponent(Screen.name || "")

        Component.onCompleted: root.connectBridge()

        onStatusChanged: function (status) {
            if (status === WebSocket.Open) {
                reconnectTimer.stop();
                bridgeSocket.sendTextMessage("snapshot");
                return;
            }
            if (status === WebSocket.Error || status === WebSocket.Closed) {
                root.shown = false;
                reconnectTimer.start();
            }
        }

        onErrorStringChanged: {
            if (status === WebSocket.Error && errorString)
                console.warn("Eyes bridge unavailable:", errorString);
        }

        onTextMessageReceived: function(message) {
            try {
                root.handleMessage(JSON.parse(message));
            } catch (error) {
                console.warn("Eyes bridge ignored a malformed message:", error);
            }
        }
    }

    Timer {
        id: reconnectTimer
        interval: 1200
        repeat: false
        onTriggered: {
            root.connectBridge();
        }
    }

    function connectBridge() {
        bridgeSocket.active = false;
        bridgeSocket.url = root.bridgeUrl + "?screen="
            + encodeURIComponent(Screen.name || "");
        bridgeSocket.active = true;
    }

    function resizeEngine() {
        root.simulation.resize(root.width, root.height, 1, true);
    }

    function handleMessage(message) {
        if (!message || typeof message !== "object") return;

        if (message.type === "snapshot") {
            root.applyState(message.state || {});
            root.shown = Boolean(message.visible);
            if (message.attention) {
                root.applyAttention(message.attention);
            }
            return;
        }

        if (message.type === "state") {
            root.applyState(message.state || {});
            return;
        }

        if (message.type === "visible") {
            root.shown = Boolean(message.visible);
            return;
        }

        if (message.type === "attention") {
            root.applyAttention(message.attention || {});
            return;
        }

        if (message.type === "action") {
            if (message.action === "blink") {
                root.simulation.blink(Boolean(message.double));
            } else if (message.action === "look") {
                root.simulation.look(
                    Number(message.x),
                    Number(message.y),
                    Number(message.duration)
                );
            }
        }
    }

    function applyState(state) {
        if (typeof state.motion === "string") {
            root.simulation.setEmotion(state.motion);
        }
    }

    function applyAttention(attention) {
        var width = Math.max(1, root.width);
        var height = Math.max(1, root.height);
        var clientX = Number(attention.x);
        var clientY = Number(attention.y);
        if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
        var gaze = EyeCore.EyesCore.getPointerGaze(
            clientX,
            clientY,
            {"left": 0, "top": 0, "width": width, "height": height},
            true
        );
        root.simulation.setPointer(gaze.x, gaze.y, Boolean(attention.active));
    }
}
