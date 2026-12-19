pragma ComponentBehavior: Bound
import QtQuick
import QtQuick.Window
import "EyesRive" as Rive
import "eyes-core.js" as EyeCore

Item {
    id: scene
    required property var simulation
    // The host holds the opening sequence while it is still settling the glass.
    property bool holdWake: false
    property var frame: null
    property var wallpaper: null
    property var direction: new EyeCore.EyesStage.StageDirection()
    onSimulationChanged: direction = new EyeCore.EyesStage.StageDirection()
    readonly property var pose: frame ? frame.pose : EyeCore.EyesCore.getPose("idle")
    readonly property var layout: EyeCore.EyesCore.getLayout(width, height, true)
    // Wayland rounds Screen.devicePixelRatio up to an integer (2 at KDE scale
    // 1.4) while the window renders at the compositor's fractional scale.
    // Size the vector target from the window's effective ratio (Qt 6.11+) and
    // fall back to the screen ratio on older Qt; see ADR-016.
    readonly property real windowPixelRatio: Window.window ? Number(Window.window.devicePixelRatio) : NaN
    readonly property real renderPixelRatio: Math.max(1,
        windowPixelRatio > 0 ? windowPixelRatio : Screen.devicePixelRatio)
    readonly property var faceMatrix: EyeCore.EyesCore.getFaceScreenMatrix(
        frame && frame.face ? frame.face : ({matrix: EyeCore.EyesCore.getFaceMatrix(0, 0, 0)}), layout)
    readonly property alias renderer: riveItem
    readonly property bool loaded: riveItem.loadingStatus === Rive.RiveQtQuickItem.Loaded

    readonly property real stageScale: frame ? frame.eyeScale / layout.scale : 1
    Rive.WorkPlane {
        id: workPlane
        anchors.fill: parent
        enabled: false
        visible: scene.loaded
        onBackdropMeasured: luma => scene.simulation.backdropLuma = luma
    }

    Timer {
        id: meter
        interval: 100
        running: scene.wallpaper !== null && !scene.holdWake && scene.loaded
        onTriggered: workPlane.measure(scene.wallpaper)
    }

    onFrameChanged: {
        workPlane.beginFrame(renderPixelRatio);
        if (frame && frame.panels.length)
            EyeCore.EyesPanels.drawPanels({mesh:workPlane,globalAlpha:1}, simulation, frame);
        workPlane.endFrame();
        const values = frame ? frame.riveInputs : {idlestill: 100};
        // Only the vector texture depends on these inputs. The glass,
        // projection and WorkPlane continue to follow every model tick.
        if (riveItem.stateMachineInterface.updateInputs(values))
            riveItem.update();
    }

    function advance(delta) {
        // Eyes open only once the vector scene is loaded, so a load stall never
        // lands in the middle of the opening.
        if (width > 0 && height > 0 && (simulation.width !== width ||
                simulation.height !== height || simulation.layout.stretchY === 1))
            simulation.resize(width,height,1,true);
        simulation.wakeHold = holdWake || !loaded;
        const dt = Math.min(delta, 0.064);
        if (simulation.update(dt) && !simulation.paused) {
            const next = direction.sample(simulation,dt);
            next.riveInputs.glass = 1;
            frame = next;
        }
    }

    Item {
        x: scene.layout.centerX + scene.pose.gazeX * scene.layout.scale
        y: scene.layout.centerY + scene.pose.gazeY * scene.layout.gazeScaleY *
            scene.layout.scale * scene.layout.stretchY
        transform: Matrix4x4 {
            readonly property var m: scene.faceMatrix
            matrix: Qt.matrix4x4(m[0], m[1], m[2], m[3],
                m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11],
                m[12], m[13], m[14], m[15])
        }

        Rive.RiveQtQuickItem {
            id: riveItem
            objectName: "rive-eyes"
            // An update requested while invisible may never reach updatePaintNode.
            onVisibleChanged: if (visible) update()
            // Allocate the vector render target at the actual output size.
            // Scaling a fixed 560x340 texture would soften large displays.
            width: 560 * scene.layout.scale * scene.renderPixelRatio
            height: 340 * scene.layout.scale * scene.layout.stretchY * scene.renderPixelRatio
            x: -width / 2
            y: -height / 2
            enabled: false
            interactive: false
            // The Rive target is already in physical pixels. Preserve its AA
            // coverage and the separate coloured foreground in a single pass.
            layer.enabled: true
            layer.smooth: true
            // QRhi allocates QSize from the floating point item rect by
            // truncation. Rounding up here adds a second bilinear resize.
            layer.textureSize: Qt.size(Math.floor(width), Math.floor(height))
            layer.effect: ShaderEffect {
                property var source
                property var pane: scene.wallpaper
                readonly property var f: scene.frame
                readonly property var p: scene.pose
                function vec(x,y,z,t) { return Qt.vector4d(x || 0,y || 0,z || 0,t || 0); }
                function color(rgb) { return rgb ? vec(rgb[0]/255,rgb[1]/255,rgb[2]/255,1) : vec(); }
                function geometry(side) {
                    return EyeCore.EyesCore.getEyeGeometry(p,side,0,f ? f.breathe : 0);
                }
                readonly property var leftGeometry: geometry("l")
                readonly property var rightGeometry: geometry("r")
                readonly property vector4d leftEye: vec(p.lx,p.ly,leftGeometry.width,leftGeometry.height)
                readonly property vector4d rightEye: vec(p.rx,p.ry,rightGeometry.width,rightGeometry.height)
                readonly property vector4d leftLid: vec(leftGeometry.upperBend,leftGeometry.lowerBend,leftGeometry.upperSlope,leftGeometry.lowerSlope)
                readonly property vector4d rightLid: vec(rightGeometry.upperBend,rightGeometry.lowerBend,rightGeometry.upperSlope,rightGeometry.lowerSlope)
                readonly property vector4d leftKnots: vec(p.lu1,p.lu3,p.ld1,p.ld3)
                readonly property vector4d rightKnots: vec(p.ru1,p.ru3,p.rd1,p.rd3)
                function field(side,eye) {
                    if (!f) return {};
                    const o=f.optics[side];
                    const g=EyeCore.EyesStage.glassField(eye,o,side);
                    // Combine fading and arriving windows in linear weights.
                    let power=0, u=0, v=0, r=0, green=0, b=0;
                    for (const l of o.incident) {
                        power+=l.power;
                        u+=l.u*l.power; v+=l.v*l.power;
                        r+=l.color[0]*l.power; green+=l.color[1]*l.power; b+=l.color[2]*l.power;
                    }
                    const k=1/Math.max(.0001,power);
                    return {
                        shift:vec(g.dx,g.dy,g.rim,g.intensity),
                        band:vec(g.axis,g.slope,g.arc,g.base),
                        lamp:vec(u*k,v*k,power,g.tilt),
                        hue:vec(r*k/255,green*k/255,b*k/255,1)
                    };
                }
                readonly property var leftField: field("l",leftGeometry)
                readonly property var rightField: field("r",rightGeometry)
                readonly property vector4d shiftL: leftField.shift || vec()
                readonly property vector4d shiftR: rightField.shift || vec()
                readonly property vector4d bandL: leftField.band || vec()
                readonly property vector4d bandR: rightField.band || vec()
                readonly property vector4d lampL: leftField.lamp || vec()
                readonly property vector4d lampR: rightField.lamp || vec()
                readonly property vector4d hueL: leftField.hue || vec()
                readonly property vector4d hueR: rightField.hue || vec()
                readonly property vector4d glassBody: color(f && f.body)
                readonly property vector4d incident: color(f && f.light)
                readonly property vector4d closure: vec(f && f.blink,f && f.rightBlink,
                    f && f.shear,scene.stageScale)
                readonly property vector4d backdrop: vec(scene.layout.scale/Math.max(1,scene.width),
                    scene.layout.stretchY*scene.layout.scale/Math.max(1,scene.height),
                    scene.layout.centerY/Math.max(1,scene.height),pane ? 1 : 0)
                readonly property vector4d offset: vec(p.gazeX,p.gazeY*scene.layout.gazeScaleY,
                    1+(f ? f.bounce : 0),1-(f ? f.bounce : 0))
                fragmentShader: Qt.resolvedUrl("amethyst.frag.qsb")
            }
            fillMode: Rive.RenderSettings.Stretch
            renderQuality: Rive.RenderSettings.High
            // The native target supplies its own MSAA independently of Plasma.
            // Use SMAA when hardware provides fewer than four coverage samples.
            postprocessingMode: Rive.RenderSettings.Automatic
            fileSource: Window.window ? decodeURIComponent(
                Qt.resolvedUrl("eyes.riv").toString().replace(/^file:\/\//, "")) : ""
            currentArtboardIndex: 0
            currentStateMachineIndex: 0
            transform: Scale {
                origin.x: riveItem.width / 2
                origin.y: riveItem.height / 2
                xScale: scene.stageScale * (1 + (scene.frame ? scene.frame.bounce : 0)) / scene.renderPixelRatio
                yScale: scene.stageScale * (1 - (scene.frame ? scene.frame.bounce : 0)) / scene.renderPixelRatio
            }
            stateMachineInterface: Rive.RiveStateMachineInput {}
        }
    }
}
