import nx from "@nx/eslint-plugin";
import baseConfig from "../../eslint.config.mjs";

const eslintConfig = [
    ...nx.configs["flat/angular"],
    ...nx.configs["flat/angular-template"],
    ...baseConfig,
    {
        files: [
            "**/*.ts"
        ],
        rules: {
            "@angular-eslint/directive-selector": [
                "error",
                {
                    type: "attribute",
                    prefix: "pbh",
                    style: "camelCase"
                }
            ],
            "@angular-eslint/component-selector": [
                "error",
                {
                    type: "element",
                    prefix: "pbh",
                    style: "kebab-case"
                }
            ],
            "@angular-eslint/prefer-on-push-component-change-detection": "error",
            "@angular-eslint/prefer-inject": "error",
            "@angular-eslint/prefer-standalone": "error",
            "@angular-eslint/prefer-host-metadata-property": "error"
        }
    },
    {
        files: [
            "**/*.html"
        ],
        rules: {
            "pbh/no-dynamic-tailwind-template": "error",
            "@angular-eslint/template/prefer-control-flow": "error",
            "@angular-eslint/template/no-outerhtml": "error"
        }
    }
];

export default eslintConfig;
