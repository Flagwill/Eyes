# Hardware MSAA already covers geometry at native pixel density. Avoid an
# additional full-target SMAA filter when at least four samples are available;
# keep SMAA for low-sample backends and as an explicitly selectable mode.
file(READ ${rive_qt_upstream}/datatypes.h rive_types_header)
string(REPLACE "\r\n" "\n" rive_types_header "${rive_types_header}")
eyes_replace_scheduling(rive_types_header
    "        SMAA = 0x01"
    "        SMAA = 0x01,\n        Automatic = 0x02")
file(CONFIGURE OUTPUT ${rive_qt_src}/datatypes.h CONTENT "${rive_types_header}" @ONLY)
eyes_replace_scheduling(rive_rhi_header
    "    PostprocessingSMAA *m_postprocessing { nullptr };"
    "    PostprocessingSMAA *m_postprocessing { nullptr };\n    bool m_automaticAntialiasing = false;")
eyes_replace_scheduling(rive_rhi_source
    "    if (postprocessingMode == RiveRenderSettings::None) {"
    "    m_automaticAntialiasing = postprocessingMode == RiveRenderSettings::Automatic;\n    if (postprocessingMode == RiveRenderSettings::None || m_automaticAntialiasing) {")
eyes_replace_scheduling(rive_rhi_source
    "    m_sampleCount = sampleCount;\n    if (!m_stencilClippingBuffer) {"
    "    m_sampleCount = sampleCount;\n    if (m_automaticAntialiasing && m_sampleCount < 4 && !m_postprocessing)\n        m_postprocessing = new PostprocessingSMAA(m_window->rendererInterface()->graphicsApi());\n    if (!m_stencilClippingBuffer) {")

# All vector clips were resolved in RiveGeometry. Only image draws still
# need the bridge's stencil path. Keep it for images and nested boards.
eyes_replace_scheduling(rive_rhi_source
    "#include \"riveqsgrhirendernode.h\""
    "#include \"riveqsgrhirendernode.h\"\n#include <rive/shapes/image.hpp>\n#include <rive/nested_artboard.hpp>")
eyes_replace_scheduling(rive_rhi_source
    "    if (!m_stencilClippingBuffer) {"
    [=[    bool needsStencil = false;
    if (!m_renderSurfaceA.valid() && !m_stencilClippingBuffer) {
        const auto board = m_artboardInstance.lock();
        if (!board) return;
        needsStencil = !board->find<rive::Image>().empty() || !board->find<rive::NestedArtboard>().empty();
    }
    if (needsStencil) {]=])
eyes_replace_scheduling(rive_rhi_source
    "    if (!m_clipPipeline) {"
    "    if (m_stencilClippingBuffer && !m_clipPipeline) {")
# The bridge's stencilBuffer parameter also selects offscreen MSAA and
# straight-alpha blending. Restrict only the stencil state itself.
eyes_replace_scheduling(rive_rhi_source
    "    if (stencilBuffer) {"
    "    if (stencilBuffer && m_stencilClippingBuffer) {")
file(CONFIGURE OUTPUT ${rive_qt_src}/riveqsgrhirendernode.h
    CONTENT "${rive_rhi_header}" @ONLY)
file(CONFIGURE OUTPUT ${CMAKE_CURRENT_BINARY_DIR}/riveqsgrhirendernode.cpp
    CONTENT "${rive_rhi_source}" @ONLY)
