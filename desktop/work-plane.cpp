#include "work-plane.h"
#include <QQuickItemGrabResult>
#include <QSGGeometryNode>
#include <QSGVertexColorMaterial>
#include <QVector4D>
#include <algorithm>
#include <cmath>

namespace {
QPointF point(const QJSValue &v) {
    return {v.property(0).toNumber(), v.property(1).toNumber()};
}

QPolygonF polygon(const QJSValue &values) {
    QPolygonF result;
    const int count = values.property("length").toInt();
    result.reserve(count);
    for (int i = 0; i < count; ++i)
        result.append(point(values.property(i)));
    return result;
}

QVector4D rgba(const QJSValue &v, qreal opacity) {
    float alpha = float(std::clamp(v.property(3).toNumber() * opacity, 0., 1.));
    return QVector4D(v.property(0).toNumber(), v.property(1).toNumber(),
                     v.property(2).toNumber(), 255) * alpha;
}

struct Paint {
    QPointF start, axis;
    QVector<QVector4D> stops;
    Paint(const QJSValue &value, qreal opacity) {
        if (value.isArray()) {
            stops.append(rgba(value, opacity));
            return;
        }
        start = point(value.property("start"));
        axis = point(value.property("end")) - start;
        axis /= std::max(1e-8, QPointF::dotProduct(axis,axis));
        const auto colors = value.property("colors");
        for (int i = 0; i < colors.property("length").toInt(); ++i)
            stops.append(rgba(colors.property(i), opacity));
    }

    QVector4D at(QPointF p) const {
        if (stops.size() == 1) return stops.front();
        const auto t = std::clamp(QPointF::dotProduct(p-start,axis),0.,1.) * (stops.size()-1);
        const int i = std::min(int(t),int(stops.size())-2);
        return stops[i] + (stops[i+1]-stops[i])*float(t-i);
    }
};

template<typename Distance>
QPolygonF halfPlane(const QPolygonF &path, Distance distance) {
    QPolygonF result;
    if (path.isEmpty()) return result;
    auto last=path.constLast();
    auto prior=distance(last);
    for (const auto &p : path) {
        const auto d=distance(p);
        if ((d<0)!=(prior<0)) result << last+(p-last)*(prior/(prior-d));
        if (d>=0) result << p;
        last=p;
        prior=d;
    }
    return result;
}

// All clipping windows are convex and clockwise in screen coordinates.
QPolygonF cropped(QPolygonF path, const QPolygonF &clip) {
    for (int i=0; i<clip.size() && !path.isEmpty(); ++i) {
        const auto a=clip[i], edge=clip[(i+1)%clip.size()]-a;
        path=halfPlane(path,[&](QPointF p) {
            return QPointF::dotProduct(p-a,{-edge.y(),edge.x()});
        });
    }
    return path;
}
}

WorkPlane::WorkPlane(QQuickItem *parent) : QQuickItem(parent) {
    setFlag(ItemHasContents);
}

void WorkPlane::beginFrame(qreal deviceScale) {
    vertices.clear();
    clip.clear();
    pixel=1/std::max(1.,deviceScale);
}

void WorkPlane::setClip(const QJSValue &values) {
    clip=polygon(values);
}

void WorkPlane::addPath(const QJSValue &points, const QJSValue &paint,
                        qreal strokeWidth, qreal opacity) {
    if (opacity<.001) return;
    const auto path=polygon(points);
    const Paint ink(paint,opacity);
    if (ink.stops.isEmpty()) return;
    auto vertex=[&](QPointF p, float coverage) {
        const QVector4D c=ink.at(p)*coverage;
        QSGGeometry::ColoredPoint2D v;
        v.set(p.x(),p.y(),qRound(c.x()),qRound(c.y()),qRound(c.z()),qRound(c.w()));
        vertices.append(v);
    };
    auto fill=[&](const QPolygonF &poly, auto emitPoint) {
        auto shape=cropped(poly,clip);
        auto fan=[&](const QPolygonF &piece) {
            for (int i=2;i<piece.size();++i) {
                emitPoint(piece[0]); emitPoint(piece[i-1]); emitPoint(piece[i]);
            }
        };
        // Insert vertices on each intermediate stop. A single quad would
        // interpolate between its corners and lose the central glass glint.
        for (int i=1; i+1<ink.stops.size(); ++i) {
            const auto offset=qreal(i)/(ink.stops.size()-1);
            auto distance=[&](QPointF p) { return QPointF::dotProduct(p-ink.start,ink.axis)-offset; };
            fan(halfPlane(shape,[&](QPointF p){ return -distance(p); }));
            shape=halfPlane(shape,distance);
        }
        fan(shape);
    };
    if (strokeWidth<=0) {
        fill(path,[&](QPointF p){ vertex(p,1); });
        return;
    }
    // Subpixel strokes need a one-device-pixel coverage ramp even when
    // the compositor's main target is single-sampled.
    for (int i=1; i<path.size(); ++i) {
        const auto a=path[i-1], b=path[i], delta=b-a;
        const qreal length=std::hypot(delta.x(),delta.y());
        if (length<.001) continue;
        const QPointF n=QPointF(-delta.y(),delta.x())/length;
        const qreal inner=std::max(0.,(strokeWidth-pixel)*.5);
        const float alpha=std::min(1.,strokeWidth/pixel);
        for (int sign : {-1,1}) {
            const auto inside=n*(inner*sign), outside=n*((inner+pixel)*sign);
            auto emitPoint=[&](QPointF p) {
                const auto r=std::abs(QPointF::dotProduct(p-a,n));
                vertex(p,alpha*std::clamp(1.-(r-inner)/pixel,0.,1.));
            };
            fill({a+inside,b+inside,b+outside,a+outside},emitPoint);
            if (inner>0) fill({a,b,b+inside,a+inside},emitPoint);
        }
    }
}

QSGNode *WorkPlane::updatePaintNode(QSGNode *previous, UpdatePaintNodeData *) {
    auto *node=static_cast<QSGGeometryNode *>(previous);
    if (vertices.isEmpty()) {
        delete node;
        return nullptr;
    }
    if (!node) {
        node=new QSGGeometryNode;
        auto *geometry=new QSGGeometry(QSGGeometry::defaultAttributes_ColoredPoint2D(),0);
        geometry->setDrawingMode(QSGGeometry::DrawTriangles);
        geometry->setVertexDataPattern(QSGGeometry::StreamPattern);
        node->setGeometry(geometry);
        node->setFlag(QSGNode::OwnsGeometry);
        node->setMaterial(new QSGVertexColorMaterial);
        node->setFlag(QSGNode::OwnsMaterial);
    }
    auto *geometry=node->geometry();
    geometry->allocate(vertices.size());
    std::copy(vertices.cbegin(),vertices.cend(),geometry->vertexDataAsColoredPoint2D());
    geometry->markVertexDataDirty();
    node->markDirty(QSGNode::DirtyGeometry);
    return node;
}

// Measure the cached frost once after loading. The tiny sample is never
// stored, and there is no readback on the animation clock.
void WorkPlane::measure(QQuickItem *frost) {
    if (!frost || !frost->window()) return;
    const auto sample=frost->grabToImage(QSize(16,10));
    if (!sample) return;
    connect(sample.data(),&QQuickItemGrabResult::ready,this,[this,sample] {
        const auto image=sample->image();
        if (image.isNull()) return;
        double sum=0, weight=0;
        for (int y=0;y<image.height();++y)
            for (int x=0;x<image.width();++x) {
                const auto c=image.pixelColor(x,y);
                sum+=qGray(c.rgb())*c.alphaF();
                weight+=c.alphaF();
            }
        if (weight>0) emit backdropMeasured(sum/(255.*weight));
    },Qt::SingleShotConnection);
}
