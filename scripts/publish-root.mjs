// Копирует готовую сборку из dist/ в корень репозитория: именно корень ветки
// main отдаёт GitHub Pages, поэтому игра открывается без изменения настроек.
import { cpSync, existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

if (!existsSync(join(dist, 'index.html'))) {
  console.error('dist/index.html не найден — сначала выполните npm run build');
  process.exit(1);
}

cpSync(join(dist, 'index.html'), join(root, 'index.html'));
rmSync(join(root, 'assets'), { recursive: true, force: true });
cpSync(join(dist, 'assets'), join(root, 'assets'), { recursive: true });

console.log('Сборка опубликована в корень репозитория: index.html + assets/');
