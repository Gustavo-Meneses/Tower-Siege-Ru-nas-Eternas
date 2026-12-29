"""
Tower Siege: Ruínas Eternas — v3.1 Dark Citadel (Wrapper Fullscreen Streamlit)
Executa a engine 100% HTML5 Canvas + Iluminação Dinâmica a 60 FPS no navegador.
Injeta automaticamente SUPABASE_URL / SUPABASE_ANON_KEY de st.secrets, se existirem.
"""
import base64
import json
from pathlib import Path
import streamlit as st
import streamlit.components.v1 as components

st.set_page_config(
    page_title="Tower Siege: Ruínas Eternas — v3.1",
    page_icon="🏰",
    layout="wide",
    initial_sidebar_state="collapsed",
)

st.markdown(
    """
    <style>
      html, body, [data-testid="stAppViewContainer"], [data-testid="stMain"] {
        background: #06070c !important;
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


def _read_supabase_secrets() -> tuple[str, str]:
    try:
        url = str(st.secrets.get("SUPABASE_URL", "")).strip()
        key = str(st.secrets.get("SUPABASE_ANON_KEY", "")).strip()
        return url, key
    except Exception:
        return "", ""


@st.cache_data(show_spinner=False)
def build_game_bundle(sb_url: str, sb_key: str) -> str:
    root = Path(__file__).resolve().parent
    html = (root / "index.html").read_text(encoding="utf-8")
    css = (root / "css" / "style.css").read_text(encoding="utf-8")

    js_files = ["config.js", "textures.js", "audio.js", "leaderboard.js", "renderer.js", "game.js"]
    js_bundle = "\n\n".join(
        (root / "js" / name).read_text(encoding="utf-8") for name in js_files
    )

    # Injeta credenciais públicas do Supabase se configuradas em Secrets do Streamlit
    if sb_url and sb_key:
        js_bundle = js_bundle.replace("supabaseUrl: ''", f"supabaseUrl: {json.dumps(sb_url)}")
        js_bundle = js_bundle.replace("supabaseAnonKey: ''", f"supabaseAnonKey: {json.dumps(sb_key)}")

    # Embute texturas CC0 da pasta assets/textures/ em base64
    terrain_uri = _image_to_data_uri(root / "assets" / "textures" / "terrain.jpg") or _image_to_data_uri(root / "assets" / "textures" / "terrain.png")
    path_uri = _image_to_data_uri(root / "assets" / "textures" / "path.jpg") or _image_to_data_uri(root / "assets" / "textures" / "path.png")

    if terrain_uri:
        js_bundle = js_bundle.replace("'./assets/textures/terrain.jpg'", repr(terrain_uri))
    if path_uri:
        js_bundle = js_bundle.replace("'./assets/textures/path.jpg'", repr(path_uri))

    html = html.replace('<link rel="stylesheet" href="css/style.css" />', f"<style>\n{css}\n</style>")
    scripts_block = "\n".join(f'  <script src="js/{name}"></script>' for name in js_files)
    html = html.replace(scripts_block, f"<script>\n{js_bundle}\n</script>")
    return html


sb_url, sb_key = _read_supabase_secrets()
components.html(build_game_bundle(sb_url, sb_key), height=900, scrolling=False)
