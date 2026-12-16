import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import react from "eslint-plugin-react";

export default [
    {
        ignores: ["lib/**/*", "spec-lib/**/*", "contrib/**/*", "modules/**/lib/**", "storybook-static/**", "public/**"],
    },
    ...tseslint.config(
        {
            files:  ["src/**/*.ts", "scripts/*.ts"],
            extends: [
                eslint.configs.recommended,
                ...tseslint.configs.recommended,
            ],
            rules: {
                "@typescript-eslint/explicit-module-boundary-types": "off",
                "@typescript-eslint/no-explicit-any": "warn",
                "@typescript-eslint/no-unused-vars": "warn",
                camelcase: ["error", {
                    properties: "never",
                    ignoreDestructuring: true,
                }],
                "no-console": "error",
            },
        },
    ),
    ...tseslint.config(
        {
            files:  ["tests/**/*.ts", "tests/**/*.spec.ts"],
            extends: [
                eslint.configs.recommended,
                ...tseslint.configs.recommended,
            ],
            rules: {
                "@typescript-eslint/explicit-module-boundary-types": "off",
                "@typescript-eslint/no-explicit-any": "warn",
                "@typescript-eslint/no-unused-vars": "warn",
                camelcase: ["error", {
                    properties: "never",
                    ignoreDestructuring: true,
                }],
                "no-console": "error",
            },
        },
    ),
    ...tseslint.config(
        {
            settings: {
                react: {
                    pragma: "Preact",
                    version: "17",
                }
            },
            files:  ["web/**/*.ts", "web/**/*.tsx"],
            extends: [
                eslint.configs.recommended,
                ...tseslint.configs.recommended,
                react.configs.flat.recommended,
                react.configs.flat['jsx-runtime'],
            ],
            rules: {
                "no-console": "off",
                "no-unused-vars": "off",
                "no-useless-constructor": "off",
                "@typescript-eslint/no-explicit-any": "warn",
                "@typescript-eslint/no-unused-vars": "error",
                "@typescript-eslint/no-useless-constructor": "error",
                "react/react-in-jsx-scope": "off",
                "react/prop-types": "off",
            },
        },
    ),
    ...tseslint.config(
        {
            settings: {
                react: {
                    version: "19",
                }
            },
            files:  ["modules/**/*.ts", "modules/**/*.tsx"],
            extends: [
                eslint.configs.recommended,
                ...tseslint.configs.recommended,
                react.configs.flat.recommended,
                react.configs.flat['jsx-runtime'],
            ],
            rules: {
                "no-console": "off",
                "@typescript-eslint/no-explicit-any": "warn",
                "@typescript-eslint/no-unused-vars": "error",
                "react/react-in-jsx-scope": "off",
                "react/jsx-uses-react": "error",
                "react/prop-types": "off",
            },
        },
    ),
];
