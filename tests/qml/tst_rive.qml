import QtQuick
import QtQuick.Window
import QtTest
import "../../build/wallpaper-ui" as Eyes
import "../../build/wallpaper-ui/eyes-core.js" as Core

Item {
    id: testScene
    property real edgeOffset: 0
    // X11 constrains oversized test windows to the monitor. Keep item and
    // window bounds equal so grabImage coordinates also work at high DPI.
    width: Math.min(1000, Math.max(560, Screen.width - 64))
    height: Math.min(700, Math.max(360, Screen.height - 96))
    Item {
        id: eyeHost
        anchors.fill: parent
        Rectangle { id: background; anchors.fill: parent; color: "white" }
        Eyes.RiveEyeScene {
            id: eyes
            anchors.fill: parent
            simulation: Core.EyesCore.createSimulation({reducedMotion: true})
            renderer.x: -renderer.width / 2 + testScene.edgeOffset / renderPixelRatio
            renderer.y: -renderer.height / 2 + testScene.edgeOffset * .43 / renderPixelRatio
        }
    }
    ShaderEffectSource {
        id: redirectedEyes
        anchors.fill: parent
        sourceItem: eyeHost
        live: true
        hideSource: false
        visible: false
    }
    Component {
        id: freshScene
        Eyes.RiveEyeScene {
            width: testScene.width
            height: testScene.height
        }
    }
    TestCase {
        name: "RiveGpuEyes"
        when: windowShown
        SignalSpy {
            id: nativeUpdates
            target: eyes.renderer
            signalName: "frameRateChanged"
        }
        Rectangle {
            id: unrelatedItem
            width: 5; height: 5
            visible: false
            NumberAnimation on opacity {
                id: unrelatedAnimation
                from: .1; to: 1; duration: 180; loops: Animation.Infinite
                running: false
            }
        }
        function init() {
            background.color = "white";
            eyeHost.layer.enabled = false;
            testScene.edgeOffset = 0;
            eyes.opacity = 1;
            eyes.simulation = Core.EyesCore.createSimulation({reducedMotion: true});
            eyes.simulation.autonomous = false;
            eyes.simulation.follow = false;
            eyes.simulation.accents = false;
            eyes.advance(0);
            tryCompare(eyes, "loaded", true, 10000);
        }
        function cleanup() {
            redirectedEyes.visible = false;
            if (eyeHost.layer.enabled) {
                eyeHost.layer.enabled = false;
                wait(80);
            }
        }
        function settle(emotion) {
            eyes.simulation.setEmotion(emotion);
            for (let i = 0; i < 240; i++) eyes.advance(1 / 60);
            wait(90);
        }
        function point(side, u, v, inset) {
            const id = eyes.simulation.emotion;
            const pose = Core.EyesActing.dress(Core.EyesCore.getPose(id),id);
            Core.EyesActing.flattenLids(pose,{[id]:1},Core.EyesStage.scores[id] ? 1 : 0);
            const eye = Core.EyesCore.getEyeGeometry(pose, side, 0, 0);
            const local = Core.EyesCore.getSurfacePoint(eye, u, v);
            const shear = Core.EyesActing.slant({[id]:1}) * (side==="l" ? 1 : -1);
            const x = 280 + pose[side + "x"] + local.x + shear * local.y;
            const y = 170 + pose[side + "y"] + local.y + (inset || 0);
            return eyes.renderer.mapToItem(eyes, x / 560 * eyes.renderer.width,
                y / 340 * eyes.renderer.height);
        }
        function sample(image, p) {
            const x = Math.round(p.x * image.width / eyes.width);
            const y = Math.round(p.y * image.height / eyes.height);
            return {r: image.red(x,y), g: image.green(x,y), b: image.blue(x,y)};
        }
        function contourNormal(side, u, edge) {
            const origin = point(side, u, edge);
            const adjacent = point(side, u + 0.001, edge);
            const tx = adjacent.x - origin.x, ty = adjacent.y - origin.y;
            const length = Math.hypot(tx, ty);
            let nx = -ty / length, ny = tx / length;
            if ((edge < 0 && ny > 0) || (edge > 0 && ny < 0)) {
                nx = -nx;
                ny = -ny;
            }
            return {x:nx, y:ny, point:origin};
        }
        function test_all_expressions_data() {
            return Core.EyesCore.EXPRESSIONS.map(e => ({tag:e.id}));
        }
        function test_all_expressions(data) {
            settle(data.tag);
            const image = grabImage(eyes);
            verify(image.red(0,0) > 250 && image.green(0,0) > 250,
                "Rive artboard must preserve the wallpaper outside the eyes");
            for (const side of ["l","r"]) {
                const center = sample(image, point(side,0,0));
                verify(Math.max(center.b,center.r) > center.g + 20 && center.g < 150,
                    "The requested expression must render as a chromatic crystal");
                for (const u of [-.8,-.6,-.4,-.2,0,.2,.4,.6,.8]) {
                    const outputPixels = image.width / eyes.width;
                    const inset = 3 / outputPixels;
                    for (const edge of [-1,1]) {
                        const normal = contourNormal(side,u,edge);
                        const inside = sample(image, {
                            x:normal.point.x-normal.x*inset,
                            y:normal.point.y-normal.y*inset,
                        });
                        const outside = sample(image, {
                            x:normal.point.x+normal.x*inset,
                            y:normal.point.y+normal.y*inset,
                        });
                        verify(Math.min(inside.r,inside.g,inside.b) < 224,"The vector contour must agree with the shared spline");
                        verify(outside.g > 250,"No feathering or glow may escape the vector contour");
                    }
                }
            }
        }
        function test_violet_surface_and_wink() {
            settle("idle");
            const image = grabImage(eyes);
            const crown = sample(image, point("l", 0, -.8));
            const base = sample(image, point("l", 0, .8));
            verify(crown.r > base.r + 5 && crown.g > base.g + 5,
                "The translucent lilac crown should be lighter than the violet base");
            eyes.simulation.reducedMotion = false;
            eyes.simulation.autonomous = true;
            eyes.simulation.setEmotion("happy");
            for (let i = 0; i < 122; i++) eyes.advance(1 / 60);
            wait(100);
            const wink = grabImage(eyes);
            verify(sample(wink, point("l", 0, 0)).g < 150);
            verify(sample(wink, point("r", 0, 0)).g > 250);
        }
        function test_blink_and_input_transparency() {
            settle("idle");
            compare(eyes.renderer.enabled,false);
            compare(eyes.renderer.interactive,false);
            const open = grabImage(eyes);
            eyes.simulation.blink();
            eyes.advance(.05); eyes.advance(.05);
            wait(80);
            const closed = grabImage(eyes);
            const p = point("l",0,0);
            verify(sample(open,p).g < 150);
            verify(sample(closed,p).g > 250,"Blink must actually close the rendered upper lid");
            for (let i=0;i<60;i++) eyes.advance(1/60);
            wait(80);
            verify(sample(grabImage(eyes),p).g < 150);
        }
        function test_entry_reaches_the_native_eyelid() {
            settle("idle");
            eyes.simulation.autonomous = true;
            eyes.simulation.reducedMotion = false;
            eyes.simulation.nextBlink = 100;
            eyes.simulation.setEmotion("happy");
            for (let i = 0; i < 30; i++) {
                eyes.advance(1 / 60);
                wait(17);
            }
            const liftedEdge = point("r", 0, -1, -6);
            verify(sample(grabImage(eyes), liftedEdge).g < 180,
                "Joy's entry must actually lift the rendered lid above its resting outline");
            eyes.simulation.autonomous = false;
            for (let i = 0; i < 180; i++) eyes.advance(1 / 60);
            wait(100);
            verify(sample(grabImage(eyes), liftedEdge).g > 250,
                "The onset must settle back smoothly when natural acting is disabled");
        }
        function test_render_target_follows_output_size() {
            compare(eyes.renderer.width,560*eyes.layout.scale*eyes.renderPixelRatio);
            compare(eyes.renderer.height,340*eyes.layout.scale*eyes.layout.stretchY*eyes.renderPixelRatio);
            verify(eyes.renderer.width>560,"The GPU target must grow with the scene");
        }
        function test_held_pose_does_not_schedule_native_updates() {
            settle("happy");
            nativeUpdates.clear();
            wait(180);
            compare(nativeUpdates.count, 0,
                "A held model must stop the native self-scheduling loop");
            unrelatedItem.visible = true;
            unrelatedAnimation.start();
            wait(220);
            unrelatedAnimation.stop();
            unrelatedItem.visible = false;
            compare(nativeUpdates.count, 0,
                "Other Plasma animations must reuse the held vector texture");
            verify(sample(grabImage(eyes), point("l",0,0)).g < 150,
                "The last model update must reach the cached GPU texture");
        }
        function test_unchanged_model_ticks_reuse_native_texture() {
            settle("idle");
            nativeUpdates.clear();
            for (let i = 0; i < 5; ++i) {
                eyes.advance(1 / 60);
                wait(35);
            }
            compare(nativeUpdates.count, 0, "Identical input batches must not redraw the vectors");
            eyes.simulation.setEmotion("surprised");
            eyes.advance(1 / 60);
            tryVerify(() => nativeUpdates.count > 0);
        }
        function test_resume_from_hidden_updates_the_cached_texture() {
            settle("idle");
            eyes.visible = false;
            eyes.simulation.setEmotion("happy");
            for (let i = 0; i < 240; i++) eyes.advance(1 / 60);
            wait(60);
            eyes.visible = true;
            eyes.advance(0);
            wait(120);
            verify(sample(grabImage(eyes), point("l",0,0)).g < 150);
        }
        function test_lazy_load_initializes_a_held_expression() {
            const simulation = Core.EyesCore.createSimulation({reducedMotion:true});
            simulation.setEmotion("happy");
            for (let i = 0; i < 240; i++) simulation.update(1 / 60);
            const fresh = createTemporaryObject(freshScene, testScene, {simulation:simulation});
            verify(fresh !== null);
            fresh.advance(0);
            tryCompare(fresh, "loaded", true, 10000);
            wait(120);
            const star = fresh.renderer.mapToItem(fresh,
                (280 + 217) / 560 * fresh.renderer.width,
                (170 - 54) / 340 * fresh.renderer.height);
            const image = grabImage(fresh);
            const x = Math.round(star.x * image.width / fresh.width);
            const y = Math.round(star.y * image.height / fresh.height);
            verify(image.green(x,y) < 237 && Math.max(image.red(x,y),image.blue(x,y)) > image.green(x,y) + 12,
                "A lazily loaded renderer must show held inputs without another model tick");
        }
        function test_curved_edges_have_pixel_coverage_data() {
            const rows = [];
            for (const e of Core.EyesCore.EXPRESSIONS) for (const offset of [0, .375, .75])
                rows.push({tag: e.id + "-" + offset, emotion: e.id, offset: offset});
            return rows;
        }
        function test_curved_edges_have_pixel_coverage(data) {
            testScene.edgeOffset = data.offset;
            settle(data.emotion);
            const image = grabImage(eyes);
            // Subtract two backgrounds to isolate alpha. A caustic can be
            // brighter than its neighbour even at identical full coverage.
            background.color = "black";
            wait(45);
            const black = grabImage(eyes);
            const sx = image.width / eyes.width, sy = image.height / eyes.height;
            let columns = 0, covered = 0, broad = 0;
            for (const side of ["l", "r"]) for (const edge of [-1, 1]) {
                let previousX = -1;
                for (let i = 0; i <= 160; i++) {
                    const p = point(side, -.8 + i * .01, edge);
                    const x = Math.round(p.x * sx), y = Math.round(p.y * sy);
                    if (x === previousX) continue;
                    previousX = x;
                    // On steep smile flanks a vertical scan runs along the
                    // edge. Use the pixel axis nearest the projected normal.
                    const normal = contourNormal(side,-.8+i*.01,edge);
                    const horizontal = Math.abs(normal.x)>Math.abs(normal.y);
                    let partial = 0;
                    for (let step = -4; step <= 4; step++) {
                        const px=x+(horizontal?step:0), py=y+(horizontal?0:step);
                        const coverage = 1 - (image.green(px,py)-black.green(px,py))/255;
                        if (coverage > .1 && coverage < .9) partial++;
                    }
                    columns++;
                    if (partial > 0) covered++;
                    if (partial > 2) broad++;
                }
            }
            verify(covered / columns > .6,
                "Curved edges need fractional pixel coverage, not binary stair steps: " + covered + "/" + columns);
            verify(broad / columns < .05,
                "Two-pixel coverage exceeded in " + broad + " of " + columns + " columns");
        }
        function test_happy_band_has_constant_thickness() {
            settle("happy");
            const image=grabImage(eyes),heights=[];
            background.color="black";
            wait(45);
            const black=grabImage(eyes);
            for(const u of [-.65,-.3,0,.3,.65]) {
                const p=point("l",u,0), x=Math.round(p.x*image.width/eyes.width);
                let count=0;
                const scale=image.height/eyes.height, centerY=p.y*scale;
                for(let y=Math.floor(centerY-85*scale);y<Math.ceil(centerY+85*scale);y++) {
                    count+=1-(image.green(x,y)-black.green(x,y))/255;
                }
                heights.push(count);
            }
            const tolerance = 2 * image.height / eyes.height;
            verify(Math.max(...heights)-Math.min(...heights)<=tolerance,
                "Rive must preserve the smile's parallel cubic lids " + heights);
        }
        function test_layered_scene_renders_upright() {
            eyeHost.layer.enabled = true;
            settle("happy");
            const image = grabImage(eyes);
            for (const side of ["l", "r"]) {
                const center = sample(image, point(side, 0, 0));
                verify(Math.max(center.b,center.r) > center.g + 20 && center.g < 150,
                    "Layer and redirected targets must sample Rive upright, not flipped");
            }
        }
        function test_shader_effect_source_scene_renders_upright() {
            // Qt renders the same item into the ShaderEffectSource texture and
            // the window with different projections. The Rive buffer is only
            // redrawn in the first pass, so the final composition must reuse
            // that pass's orientation instead of the current target's.
            redirectedEyes.visible = true;
            wait(100);
            settle("happy");
            wait(120);
            const image = grabImage(eyes);
            for (const side of ["l", "r"]) {
                const center = sample(image, point(side, 0, 0));
                verify(Math.max(center.b,center.r) > center.g + 20 && center.g < 150,
                    "Redirected targets must sample the Rive buffer with its redraw-pass orientation");
            }
            redirectedEyes.visible = false;
        }
        function test_fade_composites_premultiplied_coverage_once() {
            settle("happy");
            const p = point("l", 0, 0);
            const full = sample(grabImage(eyes), p);
            eyes.opacity = .5;
            wait(90);
            const faded = sample(grabImage(eyes), p);
            for (const channel of ["r", "g", "b"])
                verify(Math.abs(faded[channel] - (255 + full[channel]) / 2) < 4,
                    "Fades must blend premultiplied colour once, without dark fringes");
        }
        function modelPoint(x,y) {
            return eyes.renderer.mapToItem(eyes,(280+x)/560*eyes.renderer.width,
                (170+y)/340*eyes.renderer.height);
        }
        function test_face_perspective_data() {
            const rows=[];
            for(const e of Core.EyesCore.EXPRESSIONS) for(const direction of [-1,1])
                rows.push({tag:e.id+"-"+direction,emotion:e.id,direction:direction});
            return rows;
        }
        function test_face_perspective(data) {
            eyes.simulation.follow=true;
            eyes.simulation.setPointer(data.direction*40,-20,true);
            settle(data.emotion);
            const image=grabImage(eyes);
            for(const x of [-112,112]) {
                const actual=modelPoint(x,0),m=eyes.frame.face.matrix;
                const w=m[12]*x+1;
                const expectedX=eyes.layout.centerX+eyes.pose.gazeX*eyes.layout.scale+
                    m[0]*x/w*eyes.layout.scale;
                const expectedY=eyes.layout.centerY+eyes.pose.gazeY*eyes.layout.scale*
                    eyes.layout.stretchY*eyes.layout.gazeScaleY+m[4]*x/w*
                    eyes.layout.scale*eyes.layout.stretchY;
                verify(Math.abs(actual.x-expectedX)<.05 && Math.abs(actual.y-expectedY)<.05,
                    "Qt must use the shared perspective division, including high DPI");
            }
            for(const side of ["l","r"])
                verify(sample(image,point(side,0,0)).g<180,
                    "Turned eyes must actually render at their projected surface centers");
            function span(x) {
                const a=modelPoint(x,-20),b=modelPoint(x,20);
                return Math.hypot(a.x-b.x,a.y-b.y);
            }
            verify(data.direction>0 ? span(-112)>span(112) : span(112)>span(-112),
                "The near side must grow while the opposite side recedes");
            function rowWidth(y) {
                const a=modelPoint(-112,y),b=modelPoint(112,y);
                return Math.hypot(a.x-b.x,a.y-b.y);
            }
            verify(rowWidth(-20)<rowWidth(20),
                "Looking up must recede at the top edge instead of facing down");
        }
        function test_small_elements_share_the_face_plane() {
            eyes.simulation.follow=true;
            eyes.simulation.accents=true;
            eyes.simulation.setPointer(40,-20,true);
            settle("curious");
            const p=modelPoint(221.5,-24.9);
            verify(sample(grabImage(eyes),p).g<240,"The question mark must turn with both eyes");
            eyes.simulation.blink();eyes.advance(.05);eyes.advance(.05);wait(90);
            verify(sample(grabImage(eyes),p).g<240,"Turning accessories must remain independent of blink squash");
            eyes.simulation.accents=false;eyes.advance(0);wait(90);
            verify(sample(grabImage(eyes),p).g>250,"The turned accessory must still obey visibility");
        }
        function test_accessories_data() {
            return [
                {tag:"happy", x:217,y:-54},
                {tag:"curious",x:221.5,y:-24.9},
                {tag:"focused",x:-101,y:-48.56},
                {tag:"surprised",x:-212,y:-51},
                {tag:"sleepy",x:207,y:-34.5},
                {tag:"confused",x:215.08,y:-59}
            ];
        }
        function test_accessories(data) {
            eyes.simulation.accents=true;
            settle(data.tag);
            const p=modelPoint(data.x,data.y);
            const visible=sample(grabImage(eyes),p);
            verify(visible.g<237 && Math.max(visible.b,visible.r)>visible.g+12,
                data.tag+" needs a visible secondary vector cue at its authored position");
            eyes.simulation.accents=false;
            eyes.advance(1/60);
            wait(90);
            verify(sample(grabImage(eyes),p).g>250,
                "Disabling accessories must clear their actual pixels");
        }
        function test_accessories_do_not_blink() {
            eyes.simulation.accents=true;
            settle("happy");
            const p=modelPoint(217,-54);
            const before=sample(grabImage(eyes),p);
            eyes.simulation.blink();eyes.advance(.05);eyes.advance(.05);
            wait(90);
            const during=sample(grabImage(eyes),p);
            verify(Math.abs(during.g-before.g)<3 && Math.abs(during.b-before.b)<3,
                "Accessories must stay outside the eyelid blink node");
        }
        function activityFootprint(frame) {
            let minX=Infinity, minY=Infinity, maxX=-Infinity, maxY=-Infinity, count=0;
            const probe={
                setClip(){},
                addPath(points){
                    for(const pt of points) {
                        const x=pt[0], y=pt[1];
                        if(!isFinite(x) || !isFinite(y)) continue;
                        if(x<minX) minX=x; if(x>maxX) maxX=x;
                        if(y<minY) minY=y; if(y>maxY) maxY=y;
                        count++;
                    }
                }
            };
            Core.EyesPanels.drawPanels({mesh:probe,globalAlpha:1}, eyes.simulation, frame);
            return {minX,minY,maxX,maxY,count};
        }
        function test_activity_cues_data() {
            return Core.EyesCore.ACTIVITIES.map(e => ({tag:e.id}));
        }
        function test_activity_cues(data) {
            eyes.simulation.accents=true;
            settle(data.tag);
            const score=Core.EyesStage.scores[data.tag];
            compare(eyes.frame.panels.length, score.stations.length);
            const box=activityFootprint(eyes.frame);
            verify(box.count>20, data.tag+" ("+score.species+") must emit WorkPlane vertices");
            const before=grabImage(eyes);
            eyes.simulation.accents=false; eyes.advance(0); wait(90);
            const clear=grabImage(eyes);
            eyes.simulation.accents=true; eyes.advance(0);
            eyes.simulation.blink(); eyes.advance(.05); eyes.advance(.05); wait(90);
            const during=grabImage(eyes);
            const x0=Math.max(0, Math.floor(box.minX));
            const y0=Math.max(0, Math.floor(box.minY));
            const x1=Math.min(eyes.width-2, Math.ceil(box.maxX));
            const y1=Math.min(eyes.height-2, Math.ceil(box.maxY));
            // The sparse grid can fall between the nib's thin parallel lines.
            // Keep every original probe, interleave midpoints on both axes
            // and scale the required hit count by the same factor of four.
            const stepX=Math.max(2, Math.floor((x1-x0)/48))/2;
            const stepY=Math.max(2, Math.floor((y1-y0)/36))/2;
            let marks=0, stable=0;
            for(let y=y0;y<=y1;y+=stepY) for(let x=x0;x<=x1;x+=stepX) {
                const p={x,y}, c=sample(clear,p);
                if(Math.min(c.r,c.g,c.b)<254) continue;
                const a=sample(before,p), b=sample(during,p);
                if(Math.min(a.r,a.g,a.b)>246) continue;
                marks++;
                if(Math.max(Math.abs(a.r-b.r),Math.abs(a.g-b.g),Math.abs(a.b-b.b))<4) stable++;
            }
            verify(marks>48, data.tag+" ("+score.species+") must render outside the eyes (got "+marks+")");
            verify(stable>.95*marks, data.tag+" ("+score.species+") must stay independent of eyelid closure ("+stable+"/"+marks+")");
        }
        function test_mood_ambients_data() {
            return Core.EyesCore.EMOTIONS.filter(e => e.id !== "idle").map(e => ({tag:e.id}));
        }
        function test_mood_ambients(data) {
            eyes.simulation.accents=true;
            settle(data.tag);
            const mood=Core.EyesStage.moods[data.tag];
            compare(mood.room, 0);
            verify(Math.abs(eyes.frame.eyeScale - eyes.layout.scale) < 1e-4,
                data.tag+" ambient must keep full eye scale");
            compare(eyes.frame.panels.length, mood.stations.length);
            const box=activityFootprint(eyes.frame);
            verify(box.count>20, data.tag+" ("+mood.species+") must emit WorkPlane vertices");
            const before=grabImage(eyes);
            eyes.simulation.accents=false; eyes.advance(0); wait(90);
            const clear=grabImage(eyes);
            eyes.simulation.accents=true; eyes.advance(0);
            eyes.simulation.blink(); eyes.advance(.05); eyes.advance(.05); wait(90);
            const during=grabImage(eyes);
            const x0=Math.max(0, Math.floor(box.minX));
            const y0=Math.max(0, Math.floor(box.minY));
            const x1=Math.min(eyes.width-2, Math.ceil(box.maxX));
            const y1=Math.min(eyes.height-2, Math.ceil(box.maxY));
            const stepX=Math.max(2, Math.floor((x1-x0)/48));
            const stepY=Math.max(2, Math.floor((y1-y0)/36));
            let marks=0, stable=0;
            for(let y=y0;y<=y1;y+=stepY) for(let x=x0;x<=x1;x+=stepX) {
                const p={x,y}, c=sample(clear,p);
                if(Math.min(c.r,c.g,c.b)<254) continue;
                const a=sample(before,p), b=sample(during,p);
                if(Math.min(a.r,a.g,a.b)>251) continue;
                marks++;
                if(Math.max(Math.abs(a.r-b.r),Math.abs(a.g-b.g),Math.abs(a.b-b.b))<4) stable++;
            }
            verify(marks>4, data.tag+" ("+mood.species+") must render ambient pixels outside the eyes (got "+marks+")");
            verify(stable>.95*marks, data.tag+" ("+mood.species+") ambient must stay independent of blink ("+stable+"/"+marks+")");
        }
        function test_terminal_switches_focus() {
            eyes.simulation.accents=true;
            eyes.simulation.reducedMotion=false;
            eyes.simulation.autonomous=true;
            eyes.simulation.nextBlink=1000;
            eyes.simulation.setActivity("running");
            function observe(index) {
                for(let i=0;i<60;i++) eyes.advance(1/60);
                wait(90);
                const frame=eyes.frame;
                const panel=frame.panels.find(p=>p.index===index);
                verify(panel.focus>.7 && panel.scale>1);
                verify(frame.pose.gazeX*panel.x>20);
                const side=panel.x<0?"l":"r";
                verify(frame.optics[side].incident.some(l=>l.power>.3 && l.u*panel.x>0));
                return grabImage(eyes);
            }
            const left=observe(0);
            const view=Core.EyesPanels.project(eyes.frame.panels.find(p=>p.index===0),
                eyes.simulation,eyes.frame);
            const right=observe(1);
            let changed=0;
            for(let u=8;u<112;u+=4) for(let v=16;v<70;v+=4) {
                const [x,y]=view.point([u,v]);
                if(Math.abs(sample(left,{x,y}).g-sample(right,{x,y}).g)>18) changed++;
            }
            verify(changed>20,"Terminal pixels must update when gaze moves to the output pane");
        }
        function test_question_fades_through_intermediate_coverage() {
            eyes.simulation.accents=true;
            settle("curious");
            // The question follows the lifted brow during a cross-fade.
            // Measure its moving footprint rather than a single fixed point.
            function contrast(image) {
                let peak=0;
                for(let x=202;x<235;x++) for(let y=-118;y<-15;y++)
                    peak=Math.max(peak,255-sample(image,modelPoint(x,y)).g);
                return peak;
            }
            const before=contrast(grabImage(eyes));
            eyes.simulation.setEmotion("idle");
            for(let i=0;i<6;i++)eyes.advance(1/60);
            wait(90);
            const middle=contrast(grabImage(eyes));
            verify(middle<before-3 && middle>5,
                "Outgoing symbols must fade continuously " + before + " → " + middle);
            settle("idle");
            compare(contrast(grabImage(eyes)),0,"No question mark may remain after settling");
        }
    }
}
