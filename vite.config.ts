import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { resolve } from 'path';
import { cpSync, mkdirSync, renameSync, rmSync, existsSync, readFileSync, writeFileSync } from 'fs';

/** Post-build plugin: copy manifest + icons + content.css, flatten popup.html */
function extensionAssemble(): Plugin {
  return {
    name: 'extension-assemble',
    closeBundle() {
      const dist = resolve(__dirname, 'dist');

      // Copy manifest.json
      cpSync(resolve(__dirname, 'manifest.json'), resolve(dist, 'manifest.json'));

      // Copy icons (if they exist)
      const iconsDir = resolve(__dirname, 'static/icons');
      if (existsSync(iconsDir)) {
        mkdirSync(resolve(dist, 'icons'), { recursive: true });
        cpSync(iconsDir, resolve(dist, 'icons'), { recursive: true });
      }

      // Copy content.css
      const contentCss = resolve(__dirname, 'src/content/content.css');
      if (existsSync(contentCss)) {
        cpSync(contentCss, resolve(dist, 'content.css'));
      }

      // Flatten popup.html from dist/src/popup/popup.html to dist/popup.html
      const nested = resolve(dist, 'src/popup/popup.html');
      if (existsSync(nested)) {
        // Fix relative paths: ../../ → ./ since we're moving to root
        let html = readFileSync(nested, 'utf-8');
        html = html.replace(/(?:\.\.\/)+/g, './');
        writeFileSync(resolve(dist, 'popup.html'), html);
        rmSync(resolve(dist, 'src'), { recursive: true, force: true });
      }

      // Inline chunk imports into content.js and background.js
      // Content scripts can't use ES modules; background service workers
      // can but have issues with relative chunk paths in some browsers
      inlineChunks(resolve(dist, 'content.js'), dist);
      inlineChunks(resolve(dist, 'background.js'), dist);
    },
  };
}

/**
 * Content scripts in MV3 don't support ES module imports.
 * Inline any chunk imports directly into the content script.
 */
function inlineChunks(filePath: string, distDir: string) {
  if (!existsSync(filePath)) return;

  let code = readFileSync(filePath, 'utf-8');

  // Find all static imports like: import { X } from "./chunks/foo.js";
  const importRegex = /^import\s*\{([^}]+)\}\s*from\s*["']\.\/chunks\/([^"']+)["'];?\s*$/gm;
  const imports: Array<{ full: string; bindings: string; chunkFile: string }> = [];

  let match;
  while ((match = importRegex.exec(code)) !== null) {
    imports.push({
      full: match[0],
      bindings: match[1],
      chunkFile: match[2],
    });
  }

  for (const imp of imports) {
    const chunkPath = resolve(distDir, 'chunks', imp.chunkFile);
    if (!existsSync(chunkPath)) continue;

    let chunkCode = readFileSync(chunkPath, 'utf-8');

    // Replace the export declarations with const declarations
    // Handles: export { X as Y, A as B };
    const exportMatch = chunkCode.match(/^export\s*\{([^}]+)\};?\s*$/m);
    if (exportMatch) {
      chunkCode = chunkCode.replace(exportMatch[0], '');
    }

    // Build a mapping from exported names to local names
    // The import side uses: import { X as localName } from "..."
    // The chunk exports: export { localVar as X }
    const bindingPairs = imp.bindings.split(',').map(b => {
      const parts = b.trim().split(/\s+as\s+/);
      return { exported: parts[0].trim(), local: (parts[1] || parts[0]).trim() };
    });

    let exportMap = new Map<string, string>();
    if (exportMatch) {
      const exportPairs = exportMatch[1].split(',').map(b => {
        const parts = b.trim().split(/\s+as\s+/);
        return { local: parts[0].trim(), exported: (parts[1] || parts[0]).trim() };
      });
      for (const ep of exportPairs) {
        exportMap.set(ep.exported, ep.local);
      }
    }

    // Build variable assignments
    const assignments = bindingPairs.map(bp => {
      const chunkLocal = exportMap.get(bp.exported) || bp.exported;
      if (chunkLocal !== bp.local) {
        return `const ${bp.local} = ${chunkLocal};`;
      }
      return '';
    }).filter(Boolean).join('\n');

    // Replace the import statement with the chunk code + assignments
    code = code.replace(imp.full, chunkCode.trim() + '\n' + assignments);
  }

  writeFileSync(filePath, code);
}

export default defineConfig({
  base: './',
  plugins: [
    svelte({
      compilerOptions: {
        customElement: false,
      },
    }),
    extensionAssemble(),
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        content: resolve(__dirname, 'src/content/index.ts'),
        background: resolve(__dirname, 'src/background/index.ts'),
        popup: resolve(__dirname, 'src/popup/popup.html'),
      },
      output: {
        format: 'es',
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: '[name].[ext]',
      },
    },
    minify: false,
    target: 'es2022',
  },
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'src/shared'),
    },
  },
});
