# Royal Family

Королевский матч-3 на Vite + TypeScript: 100 уровней в 5 главах, сундуки за серии побед, ежедневные бонусы, кат-сценки и препятствия «ящики и цепи».

Играть: **https://pinachet164-design.github.io/Game-royal/**

## Запуск

```bash
npm ci
npm run dev
```

Игра откроется на http://localhost:3000.

## Проверка типов и сборка

```bash
npm run typecheck    # tsc --noEmit
npm run build        # типы + сборка в dist/
npm run build:pages  # сборка + копирование в корень репозитория
npm run preview      # локальный просмотр собранной игры
```

## Публикация

GitHub Pages публикует корень ветки `main`, поэтому готовая сборка лежит прямо в нём:
`index.html` + `assets/` (файлы без хеша — `app.js`, `index.css`).

- `npm run build:pages` пересобирает `dist/` и копирует результат в корень;
- workflow `.github/workflows/publish-pages.yml` делает то же на каждый пуш в `main`
  и коммитит обновлённую сборку сам.

Исходники (`src/`, `scripts/`) руками не трогаются сборкой — править нужно только их,
а `index.html` и `assets/` в корне считаются сгенерированными.

## Стек

Vite + TypeScript, без фреймворков и внешних ассетов.
