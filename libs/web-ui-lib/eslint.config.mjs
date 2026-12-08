import nx from "@nx/eslint-plugin";
import baseConfig, { deepImportPatterns, uiVendorPatterns } from "../../eslint.config.mjs";

const eslintConfig = [
    ...nx.configs["flat/angular"],
    ...nx.configs["flat/angular-template"],
    ...baseConfig,
    {
        files: ["core/**/*.{ts,tsx,cts,mts,js,jsx,cjs,mjs}"],
        rules: {
            "no-restricted-imports": ["error", {
                patterns: [
                    ...deepImportPatterns,
                    ...uiVendorPatterns,
                    { regex: "^@pbh/web-ui-lib(?:/|$)", message: "Core cannot import library entry points." },
                    { regex: "^@pbh/", message: "Core cannot depend on other workspace libraries." }
                ]
            }]
        }
    },
    {
        files: ["ui/**/*.{ts,tsx,cts,mts,js,jsx,cjs,mjs}"],
        rules: {
            "no-restricted-imports": ["error", {
                patterns: [
                    ...deepImportPatterns,
                    { regex: "^@pbh/web-ui-lib/(?:auth|formly|data|realtime)(?:/|$)", message: "UI cannot depend on auth, formly, data or realtime." },
                    { regex: "^(?:@ngx-formly/|@auth0/|(?:auth|formly|data|realtime)(?:/|$))", message: "UI cannot depend on auth, formly, data or realtime." }
                ]
            }]
        }
    },
    {
        files: [
            "**/*.json"
        ],
        rules: {
            "@nx/dependency-checks": [
                "error",
                {
                    ignoredFiles: [
                        "{projectRoot}/eslint.config.{js,cjs,mjs,ts,cts,mts}"
                    ]
                }
            ]
        },
        languageOptions: {
            parser: await import("jsonc-eslint-parser")
        }
    },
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
