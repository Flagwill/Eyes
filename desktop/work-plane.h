#pragma once

#include <QJSValue>
#include <QQuickItem>
#include <QSGGeometry>
#include <QtQml/qqmlregistration.h>

// A single native, premultiplied triangle batch for the projected panel paths.
// JS values are consumed on the GUI thread, never retained by the render node.
class WorkPlane : public QQuickItem {
    Q_OBJECT
    QML_ELEMENT
public:
    explicit WorkPlane(QQuickItem *parent = nullptr);
    Q_INVOKABLE void measure(QQuickItem *frost);
    Q_INVOKABLE void beginFrame(qreal deviceScale);
    Q_INVOKABLE void setClip(const QJSValue &points);
    Q_INVOKABLE void addPath(const QJSValue &points, const QJSValue &paint,
                             qreal strokeWidth, qreal opacity);
    Q_INVOKABLE void endFrame() { update(); }

signals:
    void backdropMeasured(qreal luma);

protected:
    QSGNode *updatePaintNode(QSGNode *previous, UpdatePaintNodeData *) override;

private:
    QVector<QSGGeometry::ColoredPoint2D> vertices;
    QPolygonF clip;
    qreal pixel = 1;
};
