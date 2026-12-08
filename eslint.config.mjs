import nx from "@nx/eslint-plugin";
import architecture from "./tools/eslint/architecture.mjs";

export const deepImportPatterns = [{
    regex: "^@pbh/web-ui-lib/(?!core$|ui/theme$|ui/components$|ui/forms$|testing$).+",
    message: "Use a public library entry point rather than a deep import."
}];
export const uiVendorPatterns = [{
    regex: "^(?:@openng/|primeng|@primeuix/)",
    message: "Optimus, PrimeNG and PrimeUIX are restricted to library ui/."
}];
export const codeFiles = ["**/*.{ts,tsx,cts,mts,js,jsx,cjs,mjs}"];

const eslintConfig = [
    ...nx.configs["flat/base"],
    ...nx.configs["flat/typescript"],
    ...nx.configs["flat/javascript"],
    {
        ignores: [
            "**/dist",
            "**/out-tsc"
        ]
    },
    {
        files: ["**/*.html"],
        plugins: { pbh: architecture }
    },
    {
        files: [
            "**/*.ts",
            "**/*.tsx",
            "**/*.js",
            "**/*.jsx"
        ],
        rules: {
            "@nx/enforce-module-boundaries": [
                "error",
                {
                    enforceBuildableLibDependency: true,
                    allow: [
                        "^.*/eslint(\\.base)?\\.config\\.[cm]?[jt]s$"
                    ],
                    depConstraints: [
                        {
                            sourceTag: "*",
                            onlyDependOnLibsWithTags: [
                                "*"
                            ]
                        }
                    ]
                }
            ]
        }
    },
    {
        files: codeFiles,
        plugins: { pbh: architecture },
        rules: {
            "pbh/architecture": "error",
            "pbh/no-dynamic-tailwind": "error",
            "pbh/on-push": "error",
            "no-restricted-imports": ["error", { patterns: [...deepImportPatterns, ...uiVendorPatterns] }]
        }
    }
];

export default eslintConfig;
