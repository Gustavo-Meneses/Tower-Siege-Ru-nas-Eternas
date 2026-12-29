# 🏰 Tower Siege: Ruínas Eternas — v3.3 Cenários Vivos

Jogo Tower Defense Roguelike 100% Web a **60 FPS nativos**, compatível com **GitHub Pages** e **Streamlit Cloud**.

## ✨ Novidades da v3.3 Cockpit Edition
- **Feitiços Ativos com Recarga (`Q` / `W` / `E`):**
  - `Q` **Chuva de Meteoros:** mira no mapa e invoca 5 meteoros mágicos que deixam crateras de lava com dano contínuo.
  - `W` **Nevasca Global:** congela todos os inimigos (-75% vel.), causa dano glacial e interrompe invocações de Necromantes/Lich.
  - `E` **Édito Dourado:** concede ouro imediato, dobra o ouro de abates (2×) e acelera a cadência das torres em +35%.
- **Novos Inimigos, Tipos de Dano & Chefes Épicos:**
  - **Tipos de Dano:** `Físico` (Arqueiro/Canhão), `Mágico` (Mago/Gelo — ignora armadura) e `Perfurante` (Balista — +25% bônus contra blindados).
  - **Cavaleiro Blindado** (65% armadura), **Necromante** (invoca Esqueletos com runas), **Golem de Obsidiana** (se estilhaça em 2 fragmentos rápidos ao morrer) e **Troll Regenerador**.
  - **Chefes com Barra de Vida no Topo:** **Senhor Lich** (Ondas 8, 13 e 15 — Escudo Arcano + invocações) e **Dragão Ancião** (Onda 15 — sopro flamejante que atordoa torres!).
- **Iluminação Dinâmica 2D Real + Trilha Sonora Dark Fantasy Procedural:**
  - Lightmap em tempo real: projéteis, torres, portais, meteoros e runas iluminam o terreno ao redor (com seletor `Ultra / Alto / Leve` no HUD).
  - Sequenciador musical em Ré Menor Harmônica (Web Audio API) que alterna entre **Calmo**, **Batalha** e **Boss**.
- **Ranking Global (Supabase REST + Fallback Local):**
  - Funciona imediatamente no modo local (`localStorage`).
  - Para ativar o **Ranking Global online**, crie um projeto grátis no Supabase, execute `supabase_leaderboard.sql` no SQL Editor e adicione a URL + chave `anon`:
    - No **Streamlit Cloud**: em *App Settings → Secrets*:
      ```toml
      SUPABASE_URL = "https://SEU-PROJETO.supabase.co"
      SUPABASE_ANON_KEY = "SUA-CHAVE-ANON"
      ```
    - No **GitHub Pages**: preencha `supabaseUrl` e `supabaseAnonKey` em `js/config.js`.

## 📁 Estrutura
```
├── app.py                     # Wrapper Fullscreen para Streamlit Cloud
├── requirements.txt           # Dependência mínima do Streamlit
├── index.html                 # Entrada direta para GitHub Pages
├── supabase_leaderboard.sql   # Tabela + RLS para Ranking Global
├── css/style.css
├── js/
│   ├── config.js              # Balanceamento, feitiços, chefes e config Supabase
│   ├── textures.js            # Texturas HD procedurais + loader CC0
│   ├── audio.js               # Trilha sonora procedural + SFX
│   ├── leaderboard.js         # Cliente REST Supabase + LocalStorage
│   ├── renderer.js            # Lightmap dinâmico + efeitos pesados + sprites HD
│   └── game.js                # Loop 60 FPS, mecânicas e interface
└── assets/textures/           # Opcional: terrain.jpg e path.jpg (CC0)
```

## 🖥️ Novidade da v3.3 — Layout Widescreen 3 Colunas (Zero Scroll)
- Removido o limite de largura (`max-width`) que criava bordas pretas laterais em telas widescreen.
- Layout travado em `100vw × 100vh` com **3 colunas** (Esquerda: Onda/Torres/Relíquias · Centro: Arena com redimensionamento dinâmico 14:10 + Feitiços · Direita: Comando Tático/Inspetor fixo + Crônicas da Batalha).
- Todas as informações ficam 100% visíveis mesmo em **67% ou 100% de zoom** no navegador.

## 🌲🌋🏔️ Novidades da v3.3 — Cenários Vivos & Mapas Otimizados
- **Caminho serpentino balanceado:** o gerador agora distribui curvas por toda a altura e largura do mapa (eliminando áreas mortas gigantes).
- **Cenários pintados em HD 2.5D específicos para cada bioma:**
  - **🏰 Ruínas Eternas:** Carvalhos Ancestrais e Pinheiros com balanço de vento, Arcos e Pilares em ruínas com braseiros acesos e Lagoas com vitórias-régias e ondulações.
  - **🌋 Abismo Vulcânico:** Vulcões Ativos com crateras de magma pulsante e fumaça, Lagos de Lava borbulhante, Pilares de Basalto e Árvores Carbonizadas com brasas.
  - **❄️ Fortaleza Glacial:** Montanhas de Gelo facetadas, Lagos Congelados espelhados, Pinheiros Nevados e Cristais Glaciais luminosos.
- **Iluminação Dinâmica Integrada:** Vulcões, Lagos de Lava, Braseiros de Ruínas e Cristais Glaciais iluminam o terreno real ao redor.
- **Interação Estratégica:** Obstáculos menores (árvores, pilares, basalto, cristais) podem ser clicados e removidos por ouro para abrir novas posições táticas de torre!
