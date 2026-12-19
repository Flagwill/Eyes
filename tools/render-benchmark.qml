import QtQuick
import "../build/wallpaper-ui" as Eyes
import "../build/wallpaper-ui/eyes-core.js" as Core

Item {
    id: root
    width: 1600
    height: 1001
    readonly property string mode: Qt.application.arguments[2] || "editing"

    // A fixed synthetic backdrop exercises both glass samples without reading
    // a user's wallpaper or measuring the one-time Plasma blur.
    Loader {
        anchors.fill: parent
        active: root.mode !== "empty"
        sourceComponent: Item {
            Rectangle {
                anchors.fill: parent
                gradient: Gradient {
                    GradientStop { position: 0; color: "#595576" }
                    GradientStop { position: 1; color: "#e4caff" }
                }
                layer.enabled: true
                id: pane
            }
            Eyes.RiveEyeScene {
                id: eyes
                anchors.fill: parent
                wallpaper: pane
                simulation: Core.EyesCore.createSimulation({
                    random: () => .5, reducedMotion: root.mode === "reduced"
                })
                Component.onCompleted: {
                    simulation.follow = false;
                    simulation.setEmotion(root.mode === "reduced" ? "idle" : root.mode);
                    advance(0);
                }
            }
            Eyes.AnimationClock {
                running: eyes.loaded
                framesPerSecond: 60
                onAdvance: delta => eyes.advance(delta)
            }
        }
    }
    FrameAnimation {
        running: root.mode === "empty"
        onTriggered: root.Window.window.update()
    }
}
