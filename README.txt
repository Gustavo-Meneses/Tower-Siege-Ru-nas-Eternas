# Texturas CC0 Customizadas (Opcional)

O jogo já gera automaticamente texturas HD procedurais (estilo pintura + relevo direcional + lajes Voronoi) sem nenhuma dependência externa.

Se quiser usar texturas fotográficas/PBR open-source (licença CC0, domínio público) baixadas do Poly Haven ou ambientCG diretamente no seu repositório GitHub Pages:

1. Baixe uma textura seamless (resolução 512x512 ou 1024x1024 JPG/PNG é o ideal para web).
2. Salve dentro desta pasta `assets/textures/` com exatamente estes nomes:
   - `terrain.jpg` -> Grama, musgo, floresta ou pedra do mapa (ex.: Poly Haven "Aerial Grass Rock" ou "Forest Ground 01")
   - `path.jpg`    -> Estrada de paralelepípedo ou lajes (ex.: ambientCG "PavingStones" ou "Cobblestone")
3. Faça commit e push! O jogo detecta e carrega automaticamente as texturas via `TS.TextureManager`.

Dica: Você também pode testar qualquer textura direto no navegador clicando nos botões "🌿 Textura Terreno" e "🪨 Textura Estrada" abaixo da arena.
