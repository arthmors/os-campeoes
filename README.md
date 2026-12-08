# Os Campeões

**Autor:** Arthur de Morais Claviijo

Site sobre a UEFA Champions League feito para um trabalho escolar. Tem calendário de jogos, classificação, artilharia, clubes, pesquisa e favoritos. O Hall da Fama reúne alguns recordes da competição.

## API utilizada

SportScore: https://sportscore.com/

## Como abrir

Abra a pasta no VS Code e rode o `index.html` com a extensão Live Server. É necessário ter internet para consultar a API e carregar as imagens.

## Arquivos

- `index.html`: páginas e menus.
- `style.css`: aparência e versão para celular.
- `script.js`: inicialização, navegação, pesquisa e favoritos.
- `api.js`: consultas, filtro da Champions e dados do site.
- `partidas.js`: calendário, destaques e detalhes dos jogos.
- `clubes.js`: clubes e detalhes dos times.
- `artilheiros.js`: artilharia e detalhes dos jogadores.
- `hall.js`: recordes históricos.
- `utilidades.js`: funções compartilhadas, preferências e componentes.

O banner mostra as partidas de segunda a domingo da semana atual, pelo horário do navegador. Se houver jogo hoje, aparece GAME DAY. Os jogos de hoje vêm primeiro no carrossel.

Os dados de partidas e classificação dependem da SportScore. Os favoritos ficam salvos no navegador. Os recordes do Hall da Fama são dados históricos fixos, consultados na UEFA em dezembro de 2026, e precisam ser atualizados manualmente.

## Desenvolvimento do projeto

O projeto foi desenvolvido e testado localmente durante a maior parte do processo, por isso nem todas as etapas de desenvolvimento foram registradas em commits no GitHub. Inicialmente, a ideia era criar um site sobre futebol em geral, mas durante o desenvolvimento decidi focar apenas na Champions League.

### Etapas de desenvolvimento

- Criação da estrutura inicial em HTML e CSS.
- Integração com a API SportScore.
- Mudança do foco do site para a Champions League.
- Correção de problemas no carregamento das partidas e na identificação de jogos ao vivo.
- Desenvolvimento da classificação, artilharia e pesquisa de clubes.
- Mudança do nome para OS CAMPEÕES e reformulação do visual em preto e roxo.
- Criação dos destaques da semana e do Hall da Fama.
- Ajustes no layout e na organização das informações.
- Reorganização do JavaScript em sete arquivos, separados por funcionalidade.
- Documentação do projeto e inclusão das imagens no README.

## Prints do site

### Início

![Página inicial](prints/inicio.png)

### Partidas

![Calendário de partidas](prints/partidas.png)

### Clubes

![Clubes participantes](prints/clubes.png)

### Artilheiros

![Artilharia](prints/artilheiros.png)

### Hall da Fama

![Hall da Fama](prints/hall-da-fama.png)

## Fontes

- https://sportscore.com/
- https://www.uefa.com/uefachampionsleague/history/rankings/
- https://www.uefa.com/uefachampionsleague/news/0257-0e910cf2494a-5185150de9d4-1000--all-time-top-scorers/
