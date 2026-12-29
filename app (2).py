"""
Tower Siege: Ruínas Eternas — Wrapper Fullscreen para Streamlit Cloud
Lê os arquivos modulares (index.html, css/style.css, js/*.js e texturas opcionais)
e executa a engine 100% HTML5 Canvas a 60 FPS no navegador do jogador.
"""
import base64
from pathlib import Path
import streamlit as st
import streamlit.components.v1 as components

st.set_page_config(
    page_title="Tower Siege: Ruínas Eternas — HD",
    page_icon="🏰",
    layout="wide",
    initial_sidebar_state="collapsed",
)

# Remove margens, header e footer do Streamlit para exibir o jogo em tela cheia
st.markdown(
    """
    <style>
      html, body, [data-testid="stAppViewContainer"], [data-testid="stMain"] {
        background: #07080d !important;
        overflow: hidden !important;
      }
      [data-testid="stHeader"], [data-testid="stToolbar"],
      [data-testid="stDecoration"], [data-testid="stSidebar"], footer {
        display: none !important;
      }
      .block-container, [data-testid="stMainBlockContainer"] {
        padding: 0 !important;
        margin: 0 !important;
        max-width: 100% !important;
      }
      iframe {
        display: block;
        width: 100% !important;
        height: 100vh !important;
        border: none !important;
      }
    </style>
    """,
    unsafe_allow_html=True,
)


def _image_to_data_uri(path: Path) -> str | None:
    if not path.exists():
        return None
    ext = path.suffix.lower().lstrip(".")
    mime = "jpeg" if ext in ("jpg", "jpeg") else ext
    b64 = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:image/{mime};base64,{b64}"


@st.cache_data(show_spinner=False)
def build_game_bundle() -> str:
    root = Path(__file__).resolve().parent
    html = (root / "index.html").read_text(encoding="utf-8")
    css = (root / "css" / "style.css").read_text(encoding="utf-8")

    js_files = ["config.js", "textures.js", "audio.js", "renderer.js", "game.js"]
    js_bundle = "\n\n".join(
        (root / "js" / name).read_text(encoding="utf-8") for name in js_files
    )

    # Embute texturas CC0 da pasta assets/textures/ em base64 (necessário no iframe do Streamlit)
    terrain_uri = _image_to_data_uri(root / "assets" / "textures" / "terrain.jpg") or _image_to_data_uri(root / "assets" / "textures" / "terrain.png")
    path_uri = _image_to_data_uri(root / "assets" / "textures" / "path.jpg") or _image_to_data_uri(root / "assets" / "textures" / "path.png")

    if terrain_uri:
        js_bundle = js_bundle.replace("'./assets/textures/terrain.jpg'", repr(terrain_uri))
    if path_uri:
        js_bundle = js_bundle.replace("'./assets/textures/path.jpg'", repr(path_uri))

    # Substitui links externos relativos pelo CSS e JS inline
    html = html.replace('<link rel="stylesheet" href="css/style.css" />', f"<style>\n{css}\n</style>")
    scripts_block = "\n".join(f'  <script src="js/{name}"></script>' for name in js_files)
    html = html.replace(scripts_block, f"<script>\n{js_bundle}\n</script>")
    return html


components.html(build_game_bundle(), height=900, scrolling=True)
