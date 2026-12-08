import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Linter} from 'eslint';
import globals from 'globals';

test('asset pipeline does not reference undeclared local variables',()=>{
 const source=readFileSync(new URL('../src/game/assetPipeline/pipeline.js',import.meta.url),'utf8');
 const diagnostics=new Linter().verify(source,[{languageOptions:{ecmaVersion:'latest',sourceType:'module',globals:{...globals.browser,...globals.node}},rules:{'no-undef':'error'}}]);
 assert.deepEqual(diagnostics,[],diagnostics.map(d=>d.line+':'+d.column+' '+d.message).join('\n'));
});
