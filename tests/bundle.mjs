import { readFile } from 'node:fs/promises';
import Module from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

/**
 * The icon package's entry point pulls in thousands of files, which took a test over ten seconds. Import only the icons a
 * source file names. The components are the same.
 */
const singleIcons = {
  name: 'single-icons',
  setup(b) {
    b.onLoad({ filter: /[\\/]src[\\/].*\.tsx$/ }, async ({ path }) => {
      const source = await readFile(path, 'utf8');
      const contents = source.replace(/import \{([^}]+)\} from (['"])@phosphor-icons\/react\2;?/g, (_, names) => names.split(',').map(n => n.trim()).filter(Boolean)
        .map(n => `import { ${n} } from '@phosphor-icons/react/dist/icons/${n.split(' ')[0].replace(/Icon$/, '')}';`).join(' '));
      return { contents, loader: 'tsx' };
    });
  },
};

/**
 * Bundle TypeScript/TSX sources for a test and load them as CommonJS, so bare imports
 * (react, react-dom/server) resolve from node_modules. CSS imports become empty.
 */
export async function loadBundle(contents) {
  const compiled = await build({ stdin: { contents, resolveDir: process.cwd() }, bundle: true, plugins: [singleIcons], write: false, format: 'cjs', platform: 'node', jsx: 'automatic', loader: { '.css': 'empty' }, define: { 'import.meta.env.DEV': 'false' } });
  const filename = fileURLToPath(import.meta.url);
  const bundled = new Module(filename);
  bundled.filename = filename;
  bundled.paths = Module._nodeModulePaths(process.cwd());
  bundled._compile(compiled.outputFiles[0].text, filename);
  return bundled.exports;
}
