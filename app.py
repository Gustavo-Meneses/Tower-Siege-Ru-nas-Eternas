"""
Tower Siege: Ruínas Eternas — v3.3 Cenários Vivos (Wrapper Fullscreen Streamlit)
- Trava o iframe em 100vw × 100dvh (sem cortar rodapé em zoom 67%, 80% ou 100%).
- Invalida cache automaticamente sempre que index.html, css/* ou js/* mudarem.
- Injeta automaticamente SUPABASE_URL / SUPABASE_ANON_KEY de st.secrets, se existirem.
"""
import base64
import hashlib
import json
from pathlib import Path
import streamlit as st
import streamlit.components.v1 as components

st.set_page_config(
    page_title="Tower Siege: Ruínas Eternas — v3.3",
    page_icon="🏰",
    layout="wide",
    initial_sidebar_state="collapsed",
)

# Força o iframe do jogo a ocupar exatamente 100vw × 100dvh sem cortes nem margens do Streamlit
st.markdown(
    """
    <style>
      html, body, [data-testid="stAppViewContainer"], [data-testid="stMain"] {
        background: #06070c !important;
        overflow: hidden !important;
        width: 100vw !important;
        height: 100vh !important;
        height: 100dvh !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      [data-testid="stHeader"], [data-testid="stToolbar"],
      [data-testid="stDecoration"], [data-testid="stSidebar"], footer {
        display: none !important;
      }
      .block-container, [data-testid="stMainBlockContainer"] {
        padding: 0 !important;
        margin: 0 !important;
        max-width: 100% !important;
        width: 100vw !important;
        height: 100vh !important;
        height: 100dvh !important;
      }
      iframe, [data-testid="stIFrame"] {
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        bottom: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        height: 100dvh !important;
        min-height: 100vh !important;
        max-height: 100vh !important;
        border: none !important;
        margin: 0 !important;
        padding: 0 !important;
        z-index: 99 !important;
      }
    </style>
    """,
    unsafe_allow_html=True,
)

JS_FILES = ["config.js", "textures.js", "audio.js", "leaderboard.js", "renderer.js", "game.js"]


def _image_to_data_uri(path: Path) -> str | None:
    if not path.exists():
        return None
    ext = path.suffix.lower().lstrip(".")
    mime = "jpeg" if ext in ("jpg", "jpeg") else ext
    b64 = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:image/{mime};base64,{b64}"


def _read_supabase_secrets() -> tuple[str, str]:
    try:
        url = str(st.secrets.get("SUPABASE_URL", "")).strip()
        key = str(st.secrets.get("SUPABASE_ANON_KEY", "")).strip()
        return url, key
    except Exception:
        return "", ""


def _compute_assets_signature(root: Path) -> str:
    """Garante que qualquer alteração em index.html, css/ ou js/ invalide o cache imediatamente."""
    h = hashlib.sha256()
    watched = [root / "index.html", root / "css" / "style.css"]
    watched += [root / "js" / name for name in JS_FILES]
    watched += [
        root / "assets" / "textures" / "terrain.jpg",
        root / "assets" / "textures" / "terrain.png",
        root / "assets" / "textures" / "path.jpg",
        root / "assets" / "textures" / "path.png",
    ]
    for p in watched:
        if p.exists():
            st_info = p.stat()
            h.update(f"{p.name}:{st_info.st_size}:{int(st_info.st_mtime_ns)}|".encode())
    return h.hexdigest()[:16]


@st.cache_data(show_spinner=False)
def build_game_bundle(sb_url: str, sb_key: str, assets_sig: str) -> str:
    root = Path(__file__).resolve().parent
    html = (root / "index.html").read_text(encoding="utf-8")
    css = (root / "css" / "style.css").read_text(encoding="utf-8")

    js_bundle = "\n\n".join(
        (root / "js" / name).read_text(encoding="utf-8") for name in JS_FILES
    )

    if sb_url and sb_key:
        js_bundle = js_bundle.replace("supabaseUrl: ''", f"supabaseUrl: {json.dumps(sb_url)}")
        js_bundle = js_bundle.replace("supabaseAnonKey: ''", f"supabaseAnonKey: {json.dumps(sb_key)}")

    terrain_uri = _image_to_data_uri(root / "assets" / "textures" / "terrain.jpg") or _image_to_data_uri(root / "assets" / "textures" / "terrain.png")
    path_uri = _image_to_data_uri(root / "assets" / "textures" / "path.jpg") or _image_to_data_uri(root / "assets" / "textures" / "path.png")

    if terrain_uri:
        js_bundle = js_bundle.replace("'./assets/textures/terrain.jpg'", repr(terrain_uri))
    if path_uri:
        js_bundle = js_bundle.replace("'./assets/textures/path.jpg'", repr(path_uri))

    html = html.replace('<link rel="stylesheet" href="css/style.css" />', f"<style>\n{css}\n</style>")
    scripts_block = "\n".join(f'  <script src="js/{name}"></script>' for name in JS_FILES)
    html = html.replace(scripts_block, f"<script>\n{js_bundle}\n</script>")
    return html


root_dir = Path(__file__).resolve().parent
sb_url, sb_key = _read_supabase_secrets()
sig = _compute_assets_signature(root_dir)
components.html(build_game_bundle(sb_url, sb_key, sig), height=800, scrolling=False)
