# 🔥 Tower Siege 3D: DOOM Citadel — v4.3 Turbo Anime Edition

## ⚡ Otimizações de RAM e FPS da v4.3
- **Fim dos vazamentos de memória (Zero Memory Leaks):** pooling de partículas (`_fxPool`), cache global de geometrias e materiais (`WorldBuilder.geo`, `sharedToon`, `basicMat`) e `.dispose()` completo de materiais/texturas ao matar inimigos, limpar feitiços ou trocar bioma.
- **Zero travamentos de shader (Shader Stutter):** removidos os `PointLight` dinâmicos de torres, portais e objetos do cenário (substituídos por halos aditivos leves em Sprite), evitando recompilação de shaders WebGL ao construir torres.
- **Redução drástica de Draw Calls:** estrada de paralelepípedos, meios-fios e todas as ameias da fortaleza convertidos para `THREE.InstancedMesh` (de ~166 draw calls para apenas **3**).
- **75% menos VRAM nas texturas:** Skydome 360° em `1024×512` (sem mipmaps) e texturas anime de terreno/estrada/muralha em `256×256`.
- **Zero engasgos de DOM/Compositor:** removido `backdrop-filter: blur` sobre o WebGL, DOM atualizado apenas quando valores mudam, Radar limitado a 12 FPS, vetores reutilizados sem Garbage Collection e **contador de FPS ao vivo** no HUD.
- **3 Perfis Gráficos no topo:** `✨ 3D: Equilibrado` (padrão rápido com contornos anime), `⚡ 3D: Turbo` (máximo FPS em PCs mais modestos) e `🔥 3D: Ultra` (com sombras).
