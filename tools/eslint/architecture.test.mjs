import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { ESLint } from "eslint";

const workspace = process.cwd();
const library = new ESLint({ cwd: path.join(workspace, "libs/web-ui-lib") });
const app = new ESLint({ cwd: path.join(workspace, "apps/showcase") });

async function lint(file, source) {
    const engine = file.startsWith("apps/") ? app : library;
    const results = await engine.lintText(source, { filePath: path.join(workspace, file) });
    assert.equal(results.length, 1, `No lint result for ${file}`);
    return results[0].messages;
}

async function rejects(file, source, rule, message) {
    const messages = await lint(file, source);
    assert.ok(messages.some((item) => item.ruleId === rule && (!message || item.message.includes(message))),
        `Expected ${rule} ${message ?? ""} for ${file}: ${JSON.stringify(messages)}`);
}

test("package boundaries coexist for all import forms", async () => {
    const core = "libs/web-ui-lib/core/src/proof.ts";
    const ui = "libs/web-ui-lib/ui/components/src/proof.ts";
    const appFile = "apps/showcase/src/app/proof.ts";
    for (const name of ["@openng/core", "@openng/foo/x", "primeng", "primeng/button", "primeng-addon", "@primeuix/themes"]) {
        await rejects(core, `import '${name}';`, "pbh/architecture", "restricted to ui/");
        await rejects(appFile, `import '${name}';`, "pbh/architecture", "restricted to ui/");
        assert.ok(!(await lint(ui, `import '${name}';`)).some((m) => m.ruleId === "pbh/architecture"));
    }
    for (const source of [
        `import '@pbh/web-ui-lib/ui/theme';`,
        `export * from '@pbh/web-ui-lib/testing';`,
        `const x = import('@pbh/web-ui-lib/ui/forms');`,
        `require('@pbh/other');`,
        `import '../../ui/theme/src/index';`,
    ]) await rejects(core, source, "pbh/architecture", "Core must not depend");
    for (const target of ["@pbh/web-ui-lib/auth", "@pbh/web-ui-lib/formly", "@pbh/web-ui-lib/data", "@pbh/web-ui-lib/realtime", "@pbh/web-ui-lib/ui/forms", "@pbh/web-ui-lib/testing", "@pbh/other", "@ngx-formly/core", "@auth0/angular-jwt"]) {
        await rejects(ui, `import '${target}';`, "pbh/architecture", "UI entries may depend");
    }
    for (const [file, source] of [
        [appFile, `import '@pbh/web-ui-lib/core/src/index';`],
        [appFile, `export * from '../../../../libs/web-ui-lib/core/src/index';`],
        [ui, `import '../../../core/src/index';`],
        [ui, `import '../../forms/src/index';`],
    ]) await rejects(file, source, "pbh/architecture", "public package name");
    for (const source of [`import '@pbh/web-ui-lib/core';`, `import '@pbh/web-ui-lib/ui/components';`, `import './local';`]) {
        assert.ok(!(await lint(ui, source)).some((m) => m.ruleId === "pbh/architecture"), source);
    }
    assert.ok(!(await lint(appFile, `import '@pbh/web-ui-lib/ui/forms';`)).some((m) => m.ruleId === "pbh/architecture"));
});

test("built-in restricted imports retain all groups in each scope", async () => {
    const core = "libs/web-ui-lib/core/src/proof.ts";
    const ui = "libs/web-ui-lib/ui/theme/src/proof.ts";
    const outside = [
        core,
        "libs/web-ui-lib/testing/src/proof.ts",
        "libs/web-ui-lib/src/proof.ts",
        "apps/showcase/src/app/proof.ts",
    ];
    for (const file of outside) {
        for (const target of ["@openng/core", "primeng/button", "primeng-addon", "@primeuix/themes", "@pbh/web-ui-lib/core/src/private"]) {
            await rejects(file, `import '${target}';`, "no-restricted-imports");
        }
    }
    for (const target of ["@pbh/web-ui-lib/core", "@pbh/web-ui-lib/ui/theme", "@pbh/web-ui-lib/testing", "@pbh/other"]) {
        await rejects(core, `export * from '${target}';`, "no-restricted-imports");
    }
    for (const target of ["@pbh/web-ui-lib/auth", "@pbh/web-ui-lib/formly", "@pbh/web-ui-lib/data", "@pbh/web-ui-lib/realtime", "@ngx-formly/core", "@auth0/angular-jwt", "@pbh/web-ui-lib/core/src/private"]) {
        await rejects(ui, `import '${target}';`, "no-restricted-imports");
    }
    for (const target of ["@openng/core", "primeng/button", "@primeuix/themes", "@pbh/web-ui-lib/core", "@pbh/web-ui-lib/ui/theme"]) {
        assert.ok(!(await lint(ui, `import '${target}';`)).some((m) => m.ruleId === "no-restricted-imports"), target);
    }
});

test("dynamic prefixed classes fail, static alternatives pass", async () => {
    const file = "libs/web-ui-lib/ui/components/src/proof.ts";
    for (const source of ["const x = 'pbh:bg-' + color;", "const x = 'pbh:' + name;", "const x = `pbh:bg-${color}-500`;"]) {
        await rejects(file, source, "pbh/no-dynamic-tailwind");
    }
    for (const source of ["const x = color ? 'pbh:bg-red-500' : 'pbh:bg-blue-500';", "const x = 'pbh:bg-' + 'red-500';"]) {
        assert.ok(!(await lint(file, source)).some((m) => m.ruleId === "pbh/no-dynamic-tailwind"));
    }
    const template = "libs/web-ui-lib/ui/components/src/proof.html";
    for (const source of [
        `<div [class]="'pbh:bg-' + color"></div>`,
        `<div [class]="'pbh:' + name"></div>`,
        `<div [ngClass]="\`pbh:bg-\${color}-500\`"></div>`,
        `<div class="pbh:bg-{{color}}"></div>`,
    ]) await rejects(template, source, "pbh/no-dynamic-tailwind-template");
    assert.ok(!(await lint(template, `<div [class]="color ? 'pbh:bg-red-500' : 'pbh:bg-blue-500'"></div>`)).some((m) => m.ruleId === "pbh/no-dynamic-tailwind-template"));
    await rejects(file, `import { Component } from '@angular/core'; @Component({ selector: 'pbh-test', template: '<div [class]="\\'pbh:bg-\\' + color"></div>' }) export class Test { color = 'red'; }`, "pbh/no-dynamic-tailwind-template");
});

test("Angular conventions apply to library and showcase", async () => {
    for (const file of ["libs/web-ui-lib/core/src/proof.ts", "apps/showcase/src/app/proof.ts"]) {
        const cases = [
            [`import { Component } from '@angular/core'; @Component({ selector: 'wrong', template: '' }) class C {}`, "@angular-eslint/component-selector"],
            [`import { Directive } from '@angular/core'; @Directive({ selector: '[wrong]' }) class D {}`, "@angular-eslint/directive-selector"],
            [`import { Component, ChangeDetectionStrategy } from '@angular/core'; @Component({selector: 'pbh-test', template: '', changeDetection: ChangeDetectionStrategy.Eager}) class C {}`, "@angular-eslint/prefer-on-push-component-change-detection"],
            [`import { Component as Cmp, ChangeDetectionStrategy as CD } from '@angular/core'; @Cmp({selector: 'pbh-test', template: '', changeDetection: CD.Eager}) class C {}`, "pbh/on-push"],
            [`import { Component } from '@angular/core'; @Component({selector: 'pbh-test', template: '', changeDetection: strategy}) class C {}`, "pbh/on-push"],
            [`import { Component } from '@angular/core'; @Component({selector: 'pbh-test', template: ''}) class C {}`, "pbh/on-push"],
            [`import { Directive } from '@angular/core'; @Directive({selector: '[pbhTest]', standalone: false}) class D {}`, "@angular-eslint/prefer-standalone"],
            [`import { Injectable } from '@angular/core'; @Injectable() class S { constructor(private dep: Dep) {} }`, "@angular-eslint/prefer-inject"],
            [`import { Directive, HostBinding } from '@angular/core'; @Directive({selector: '[pbhTest]'}) class D { @HostBinding('class.x') x = true; }`, "@angular-eslint/prefer-host-metadata-property"],
        ];
        for (const [source, rule] of cases) await rejects(file, source, rule);
        assert.ok(!(await lint(file, `import { Component as Cmp, ChangeDetectionStrategy as CD } from '@angular/core'; @Cmp({selector: 'pbh-test', template: '', changeDetection: CD.OnPush}) class C {}`)).some((m) => m.ruleId === "pbh/on-push"));
    }
    for (const file of ["libs/web-ui-lib/ui/components/src/proof.html", "apps/showcase/src/app/proof.html"]) {
        await rejects(file, `<div *ngIf="ok"></div>`, "@angular-eslint/template/prefer-control-flow");
        await rejects(file, `<div [outerHTML]="value"></div>`, "@angular-eslint/template/no-outerhtml");
    }
});
