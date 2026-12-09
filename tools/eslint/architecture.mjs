import path from "node:path";

const root = path.resolve("libs/web-ui-lib");
const workspaceLibs = path.resolve("libs");
const packageName = "@pbh/web-ui-lib";
const entries = ["", "core", "ui/theme", "ui/components", "ui/forms", "testing"];
const publicNames = new Set(entries.map((entry) => packageName + (entry ? `/${entry}` : "")));
const prefix = /(?:^|\s)pbh:[^\s]*$/;

function entryFor(file) {
    const relative = path.relative(root, file).split(path.sep).join("/");
    if (relative.startsWith("../") || relative === "..") return null;
    if (relative.startsWith("ui/")) return relative.split("/").slice(0, 2).join("/");
    return ["core", "testing"].includes(relative.split("/")[0]) ? relative.split("/")[0] : "";
}

function inDirectory(file, directory) {
    const relative = path.relative(directory, file);
    return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

const architecture = {
    meta: {
        type: "problem",
        schema: [],
        messages: {
            uiOnly: "Optimus, PrimeNG and PrimeUIX imports are restricted to ui/.",
            deep: "Import library entry points by their public package name, not a deep or cross-entry source path.",
            core: "Core must not depend on other workspace libraries or package entry points.",
            ui: "UI entries may depend only on their own entry and the public core entry.",
        },
    },
    create(context) {
        const file = path.resolve(context.filename);
        const currentEntry = entryFor(file);
        const isUi = currentEntry?.startsWith("ui/") ?? false;
        function check(node, value) {
            if (typeof value !== "string") return;
            if (/^(?:@openng\/|primeng|@primeuix\/)/.test(value) && !isUi) {
                context.report({ node, messageId: "uiOnly" });
            }
            const relative = value.startsWith(".");
            const resolved = relative ? path.resolve(path.dirname(file), value) : null;
            const targetEntry = resolved && inDirectory(resolved, root) ? entryFor(resolved) : null;
            const isOwnPackage = value === packageName || value.startsWith(`${packageName}/`);
            if ((isOwnPackage && !publicNames.has(value)) ||
                (relative && targetEntry !== null && targetEntry !== currentEntry)) {
                context.report({ node, messageId: "deep" });
            }
            const otherWorkspaceLib = relative && inDirectory(resolved, workspaceLibs) && !inDirectory(resolved, root);
            const internalPackage = value.startsWith("@pbh/");
            const forbiddenUiPackage = /^(?:@ngx-formly\/|@auth0\/|(?:auth|formly|data|realtime)(?:\/|$))/.test(value);
            const targetName = isOwnPackage && publicNames.has(value) ? value.slice(packageName.length).replace(/^\//, "") : null;
            if (currentEntry === "core" &&
                (otherWorkspaceLib || internalPackage || (targetEntry !== null && targetEntry !== "core"))) {
                context.report({ node, messageId: "core" });
            }
            if (isUi &&
                (otherWorkspaceLib || forbiddenUiPackage || (internalPackage && (targetName === null || (targetName !== "core" && targetName !== currentEntry))) ||
                 (targetEntry !== null && targetEntry !== "core" && targetEntry !== currentEntry))) {
                context.report({ node, messageId: "ui" });
            }
        }
        return {
            ImportDeclaration: (node) => check(node.source, node.source.value),
            ExportNamedDeclaration: (node) => node.source && check(node.source, node.source.value),
            ExportAllDeclaration: (node) => check(node.source, node.source.value),
            ImportExpression: (node) => check(node.source, node.source.value),
            CallExpression(node) {
                if (node.callee.type === "Identifier" && node.callee.name === "require" && node.arguments.length === 1) {
                    check(node.arguments[0], node.arguments[0].value);
                }
            },
        };
    },
};

function staticText(node) {
    if (!node) return null;
    if (typeof node.value === "string") return node.value;
    if ((node.type === "BinaryExpression" && node.operator === "+") || (node.constructor?.name === "Binary" && node.operation === "+")) {
        const left = staticText(node.left);
        const right = staticText(node.right);
        return left === null || right === null ? null : left + right;
    }
    return null;
}

const dynamicClass = {
    meta: {
        type: "problem",
        schema: [],
        messages: { dynamic: "Use complete static prefixed Tailwind class names, not dynamically constructed fragments." },
    },
    create(context) {
        return {
            BinaryExpression(node) {
                if (node.operator === "+" && prefix.test(staticText(node.left) ?? "") && staticText(node.right) === null) {
                    context.report({ node, messageId: "dynamic" });
                }
            },
            TemplateLiteral(node) {
                if (node.expressions.length && node.quasis.slice(0, -1).some((part) => prefix.test(part.value.cooked ?? part.value.raw))) {
                    context.report({ node, messageId: "dynamic" });
                }
            },
        };
    },
};

const onPush = {
    meta: {
        type: "problem",
        schema: [],
        messages: { onPush: "Components must explicitly declare changeDetection: ChangeDetectionStrategy.OnPush." },
    },
    create(context) {
        const components = new Set(["Component"]);
        const strategies = new Set(["ChangeDetectionStrategy"]);
        const namespaces = new Set();
        return {
            ImportDeclaration(node) {
                if (node.source.value !== "@angular/core") return;
                for (const specifier of node.specifiers) {
                    if (specifier.type === "ImportNamespaceSpecifier") namespaces.add(specifier.local.name);
                    if (specifier.imported?.name === "Component") components.add(specifier.local.name);
                    if (specifier.imported?.name === "ChangeDetectionStrategy") strategies.add(specifier.local.name);
                }
            },
            ClassDeclaration(node) {
                for (const decorator of node.decorators ?? []) {
                    const call = decorator.expression;
                    if (call.type !== "CallExpression") continue;
                    const callee = call.callee;
                    if (!(callee.type === "Identifier" && components.has(callee.name)) &&
                        !(callee.type === "MemberExpression" && !callee.computed &&
                          callee.object.type === "Identifier" && namespaces.has(callee.object.name) && callee.property.name === "Component")) continue;
                    const metadata = call.arguments[0];
                    if (metadata?.type !== "ObjectExpression") {
                        context.report({ node: call, messageId: "onPush" });
                        continue;
                    }
                    let found = false;
                    for (const property of metadata.properties) {
                        if (property.type !== "Property" || property.computed || (property.key.name ?? property.key.value) !== "changeDetection") continue;
                        found = true;
                        const value = property.value;
                        const object = value.object;
                        const strategy = object?.type === "Identifier" && strategies.has(object.name) ||
                            object?.type === "MemberExpression" && !object.computed && object.object.type === "Identifier" &&
                            namespaces.has(object.object.name) && object.property.name === "ChangeDetectionStrategy";
                        if (value.type !== "MemberExpression" || value.computed || value.property.name !== "OnPush" || !strategy) {
                            context.report({ node: value, messageId: "onPush" });
                        }
                    }
                    if (!found) context.report({ node: metadata, messageId: "onPush" });
                }
            },
        };
    },
};

const dynamicTemplateClass = {
    meta: dynamicClass.meta,
    create(context) {
        const checked = new Set();
        return {
            BoundAttribute(node) {
                if (!["class", "ngClass"].includes(node.name) || checked.has(node)) return;
                checked.add(node);
                const seen = new WeakSet();
                function hasDynamic(ast) {
                    if (!ast || typeof ast !== "object" || seen.has(ast)) return false;
                    seen.add(ast);
                    const kind = ast.constructor?.name;
                    if (kind === "Binary" && ast.operation === "+" &&
                        prefix.test(staticText(ast.left) ?? "") && staticText(ast.right) === null) return true;
                    if (kind === "Interpolation" && ast.strings.slice(0, -1).some((part) => prefix.test(part))) return true;
                    if (kind === "TemplateLiteral" && ast.elements.slice(0, -1).some((part) => prefix.test(part.text))) return true;
                    return Object.entries(ast).some(([key, value]) =>
                        !["sourceSpan", "span", "nameSpan", "source", "location", "errors"].includes(key) &&
                        (Array.isArray(value) ? value.some(hasDynamic) : hasDynamic(value)));
                }
                if (hasDynamic(node.value.ast)) {
                    context.report({ loc: context.sourceCode.parserServices.convertNodeSourceSpanToLoc(node.sourceSpan), messageId: "dynamic" });
                }
            },
        };
    },
};

export default { rules: { architecture, "no-dynamic-tailwind": dynamicClass, "no-dynamic-tailwind-template": dynamicTemplateClass, "on-push": onPush } };
