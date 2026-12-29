# 🏰 Tower Siege: Ruínas Eternas (v2.0 HD)

Versão 100% Web em **HTML5 Canvas 2D HD (60 FPS nativos)** com arquitetura modular de mini-engine, zero dependências externas e publicação direta via **GitHub Pages**.

## ✨ Novidades da v2.0 HD
- **Fim do visual 8-bit:** renderização HiDPI (`devicePixelRatio`), anti-aliasing ativo, texturas procedurais PBR-style (ruído FBM + lajes Voronoi com sombreamento direcional), iluminação aditiva dinâmica (`lighter`), brasas atmosféricas e torres com peças animadas/rotativas.
- **Suporte nativo a texturas Open-Source (CC0):** coloque `terrain.jpg` e `path.jpg` em `assets/textures/` ou teste qualquer imagem do Poly Haven / ambientCG ao vivo pelos botões abaixo da arena.
- **3 Biomas selecionáveis:** *Ruínas Eternas*, *Abismo Vulcânico* e *Fortaleza Glacial*.
- **Progressão completa:** 5 torres evoluíveis até o Nível 3, seletor de mira (*Primeiro*, *Mais Forte*, *Mais Perto*), venda com 70% de reembolso, 6 tipos de inimigos (incluindo Dragão Boss com asas animadas), 10 melhorias roguelike funcionais, velocidade 1×/2×, Auto-Onda, áudio procedural via Web Audio API e recorde persistente em `localStorage`.

## 📁 Estrutura do Repositório
```
├── index.html
├── css/
│   └── style.css
├── js/
│   ├── config.js       # Torres, inimigos, biomas e melhorias
│   ├── textures.js     # Gerador HD procedural + loader de texturas CC0
│   ├── audio.js        # Sintetizador Web Audio API
│   ├── renderer.js     # Renderizador HD Canvas 2D + iluminação + partículas
│   └── game.js         # Game loop com delta time, IA e UI
├── assets/
│   └── textures/       # Coloque terrain.jpg e path.jpg (CC0) aqui
├── ASSETS_LICENSES.md
└── README.md
```

## 🚀 Deploy Instantâneo (Zero Instalação Local)
1. Suba estes arquivos para a branch `main` do seu repositório no GitHub.
2. Vá em **Settings → Pages → Build and deployment → Source: Deploy from a branch (`main` / `root`)**.
3. Em ~1 minuto o jogo estará online a 60 FPS em qualquer navegador ou celular.

## ☁️ Deploy no Streamlit Cloud (Alternativa)
Se quiser manter o jogo no Streamlit Cloud usando a mesma engine 60 FPS:
1. Certifique-se de que `app.py` e `requirements.txt` estão na raiz do repositório junto com `index.html`, `css/` e `js/`.
2. Nas configurações do app no Streamlit Cloud, aponte o **Main file path** para `app.py`.
