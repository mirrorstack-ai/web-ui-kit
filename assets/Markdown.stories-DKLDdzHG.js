import{r as w,j as s}from"./iframe-BLI41aUN.js";import{c as y}from"./cn-IyxL_b2c.js";import"./preload-helper-PPVm8Dsz.js";const N=/(\*\*[^*]+\*\*|`[^`]+`)/g,j=/\r\n?/g,p=/^(#{1,3}) (.*)$/,u=/^[-*] /,b={1:{Tag:"h3",cls:"text-xl font-medium text-on-surface mt-4 first:mt-0"},2:{Tag:"h4",cls:"text-base font-medium text-on-surface mt-4 first:mt-0"},3:{Tag:"h5",cls:"text-sm font-medium text-on-surface mt-3 first:mt-0"}};function g(l){return l.split(N).map((n,t)=>n?n.startsWith("**")&&n.endsWith("**")?s.jsx("strong",{className:"font-semibold text-on-surface",children:n.slice(2,-2)},t):n.startsWith("`")&&n.endsWith("`")?s.jsx("code",{className:"font-mono bg-surface-container text-on-surface px-1 py-0.5 rounded text-xs",children:n.slice(1,-1)},t):s.jsx("span",{children:n},t):null)}const f=w.memo(function({source:h,className:n}){const t=h.replace(j,`
`).split(`
`),o=[];let e=0;for(;e<t.length;){const i=t[e],c=i.match(p);if(c){const a=c[1].length,r=c[2],{Tag:d,cls:x}=b[a];o.push(s.jsx(d,{className:x,children:r},o.length)),e++;continue}if(i.startsWith("```")){const a=i.slice(3),r=[];for(e++;e<t.length&&!t[e].startsWith("```");)r.push(t[e]),e++;e++,o.push(s.jsxs("pre",{className:"text-xs font-mono bg-surface-container text-on-surface p-3 rounded-lg overflow-x-auto leading-relaxed",children:[a&&s.jsx("span",{className:"block text-on-surface-variant/60 mb-1",children:a}),s.jsx("code",{children:r.join(`
`)})]},o.length));continue}if(u.test(i)){const a=[];for(;e<t.length&&u.test(t[e]);)a.push(t[e].slice(2)),e++;o.push(s.jsx("ul",{className:"list-disc pl-5 space-y-0.5 text-sm text-on-surface leading-relaxed",children:a.map((r,d)=>s.jsx("li",{children:g(r)},d))},o.length));continue}if(i.trim()===""){e++;continue}const m=[];for(;e<t.length&&t[e].trim()!==""&&!p.test(t[e])&&!t[e].startsWith("```")&&!u.test(t[e]);)m.push(t[e]),e++;o.push(s.jsx("p",{className:"text-sm text-on-surface-variant leading-relaxed",children:g(m.join(" "))},o.length))}return s.jsx("div",{className:y("space-y-2",n),children:o})});f.__docgenInfo={description:"",methods:[],displayName:"Markdown",props:{source:{required:!0,tsType:{name:"string"},description:""},className:{required:!1,tsType:{name:"string"},description:""}}};const v={title:"UI/Data/Markdown",component:f,decorators:[l=>s.jsx("div",{className:"w-full max-w-prose bg-surface p-6",children:s.jsx(l,{})})]},E=`## What you'll get

Install **My Module** and your app picks up a new set of pages, actions, and notifications — no setup screens to fight through.

## How it shows up

- A new section in your sidebar where you can pick up where you left off
- Quick actions surfaced on the relevant detail pages
- Notifications when something happens that needs your attention

## Quick start

Drop a handler into another module to call into this one:

\`\`\`ts
import ms from "@mirrorstack/sdk";

const result = await ms.Call("@me/my-module", "do.thing", { /* ... */ });
\`\`\`

## Notes

This module is **read-only** for other modules — writes go through registered \`handlers\`, not direct table writes.`,H={args:{source:E}},T={args:{source:`# Heading level 1

## Heading level 2

### Heading level 3

Body text follows the smallest heading.`}},W={args:{source:`Most lines render as paragraphs with **bold** and \`code\` inline.

- First bullet with a \`code\` ref
- **Bold bullet** with emphasis
- Plain bullet

A second paragraph follows the list.`}},L={args:{source:"Fenced code blocks render with a monospace surface and an optional language label.\n\n```ts\nfunction greet(name: string): string {\n  return `Hello, ${name}!`;\n}\n```"}},M={args:{source:""}},A=["Playground","Headings","ListsAndInlines","FencedCode","Empty"];export{M as Empty,L as FencedCode,T as Headings,W as ListsAndInlines,H as Playground,A as __namedExportsOrder,v as default};
