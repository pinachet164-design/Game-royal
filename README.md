# Royal Family

Королевский матч на Vite + TypeScript: 100 уровней в 5 главах, сундуки за серии побед, ежедневные бонусы, кат-сценки и препятствия «ящики и цепи». За фигуры дают спецкамни: 4 в ряд — полосатый, Г/Т-образная пятёрка — бомба, 5 в ряд — радуга; они срабатывают цепной реакцией.

Играть: **https://pinachet164-design.github.io/Game-royal/**

## Запуск

```bash
npm ci
npm run dev
```

Игра откроется на http://localhost:3000.

## Проверка типов и сборка

```bash
npm run typecheck   # tsc --noEmit
npm run build       # типы + сборка в dist/
npm run preview     # локальный просмотр собранной игры
```

Исходники лежат в `src/` (точка входа — `src/index.html`), сборка — в `dist/`.

## Публикация

Workflow `.github/workflows/deploy-pages.yml` на каждый пуш в `main` собирает проект
и публикует `dist/` на GitHub Pages через `actions/deploy-pages`.
Отдельная настройка репозитория не нужна.
