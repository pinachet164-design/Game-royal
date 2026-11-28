# Royal Family

Королевский матч-3 на Vite + TypeScript: 100 уровней в 5 главах, сундуки за серии побед, ежедневные бонусы, кат-сценки и препятствия «ящики и цепи».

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

## Публикация

Каждый пуш в `main` собирает `dist/` и выкладывает его на GitHub Pages
(workflow `.github/workflows/deploy-pages.yml`). Однократно нужно включить Pages:
**Settings → Pages → Source: GitHub Actions**. Адрес игры —
`https://pinachet164-design.github.io/Game-royal/`.
