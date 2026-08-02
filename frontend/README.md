# React + TypeScript + Vite

本模板提供最小配置，用于在 Vite 中运行 React，支持 HMR，并包含部分 ESLint 规则。

目前有两个官方插件可选：

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) 使用 [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) 使用 [SWC](https://swc.rs/)

## React Compiler

本模板未默认启用 React Compiler，因其会影响开发与构建性能。若要启用，请参阅[官方文档](https://react.dev/learn/react-compiler/installation)。

## 扩展 ESLint 配置

若你在开发面向生产的应用，建议更新配置以启用「类型感知」的 lint 规则：

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // 其他配置……

      // 删除 tseslint.configs.recommended，并替换为下面这项
      tseslint.configs.recommendedTypeChecked,
      // 或改用下面这项以获得更严格规则
      tseslint.configs.strictTypeChecked,
      // 可选：加入下面这项以获得风格相关规则
      tseslint.configs.stylisticTypeChecked,

      // 其他配置……
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // 其他选项……
    },
  },
])
```

你也可以安装 [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) 与 [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom)，以使用面向 React 的 lint 规则：

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // 其他配置……
      // 为 React 启用 lint 规则
      reactX.configs['recommended-typescript'],
      // 为 React DOM 启用 lint 规则
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // 其他选项……
    },
  },
])
```
