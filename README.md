# 🔥 Tower Siege 3D: DOOM Citadel — v4.1

## ✨ Correções & Melhorias da v4.1
- **WASD 100% corrigido:** eliminado o bug de rotação `rotation.z` herdado da câmera orbital do menu e movimentação recalculada diretamente a partir dos vetores `forward` e `right` reais da câmera (`W` frente, `S` trás, `A` esquerda, `D` direita).
- **Mouse travado como direcional 360°:** usa Pointer Lock nativo quando permitido + **Modo Mira Livre 360°** com cursor oculto e *Edge-Turn* contínuo nas bordas (funciona 100% mesmo dentro de iframes do Streamlit Cloud!).
- **Menu completo no `ESC`:** pausa o jogo, libera o cursor e oferece **Continuar**, **Sensibilidade do Mouse**, **Inverter Eixo Y**, **Trocar Bioma 3D**, **Novo Mapa**, **Ranking Global** e **Voltar ao Menu Principal** (também acessível pelo botão `☰ [ESC] Menu` no topo).
