// Draws the landscapes behind the banners: node scripts/generate-scenes.mjs
// The seed keeps every star and tree in the same place each time.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const repeat = (count, draw) => Array.from({ length: count }, (_, index) => draw(index)).join("");
const n = (value) => String(Math.round(value * 100) / 100);
const path = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
const pine = (x, y, height, fill) => `<use href="#pine" transform="translate(${n(x)} ${n(y)}) scale(${n(height / 100)})" fill="${fill}"/>`;

const palettes = {
    castle: ["#0c172c", "#263e69", "#686695", "#e19880"],
    lighthouse: ["#0d2136", "#246780", "#83c2cd", "#f7c589"],
    camp: ["#271e43", "#734372", "#d37970", "#ffba70"],
};

function scene(name, seedValue) {
    let seed = seedValue;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

    const tower = (x, y, width, height, roof, flag = false) => `<g transform="translate(${x} ${y})">`
        + path(`M0 0v-${height}h${width}V0Z`, "#131c34")
        + path(`M0 0v-${height}h${n(width * 0.26)}V0Z`, "#293049")
        + path(`M-3 -${height - 5}v-6L${width / 2} -${height + roof} ${width + 3} -${height + 1}v6Z`, "#0c172d")
        + path(`M-3 -${height + 1}L${width / 2} -${height + roof} ${n(width * 0.2)} -${height + 1}Z`, "#414059")
        + `<path stroke="#181d34" stroke-width="1.8" d="M${width / 2} -${height + roof}v-13"/>`
        + (flag ? path(`M${width / 2} -${height + roof + 13}q14 6 35 0l-10 7 7 2q-15 6-32 1Z`, "#bb6546") : "")
        + repeat(Math.floor(height / 20), (row) => repeat(Math.ceil(width / 10), (column) =>
            `<rect width="2.6" height="6" rx="1" x="${4 + column * 9}" y="${-height + 10 + row * 18}" fill="${random() < 0.63 ? "#ffcd79" : "#070f27"}"/>`))
        + "</g>";

    const subjects = {
        castle: () => tower(799, 235, 17, 75, 38) + tower(818, 222, 25, 100, 49) + tower(846, 224, 29, 127, 56, true)
            + tower(871, 226, 14, 80, 29) + tower(890, 238, 20, 99, 43) + tower(916, 240, 13, 57, 29)
            + path("M794 244V197H829V169L852 140L877 169V191H923V244Z", "#101b31")
            + tower(810, 245, 21, 54, 30) + tower(873, 246, 18, 65, 41) + tower(904, 245, 15, 37, 22)
            + path("M841 245v-31q10-21 20 0v31", "#ffc275")
            + repeat(3, (index) => `<rect x="${841 + index * 9}" y="175" width="3" height="13" rx="2" fill="#ffca78"/>`),
        lighthouse: () => path("M832 243L846 110H880L894 243Z", "#142336") + path("M844 173L847 134H880L883 157Z", "#d88f69")
            + path("M842 118V90H883V118Z", "#ffda8b") + path("M835 90L862 62L890 90ZM836 118H889V125H836Z", "#0d1d30")
            + path("M845 92L460 198L845 111Z", "#ffe2a751"),
        camp: () => path("M722 249L827 132L960 241Z", "#111a2d") + path("M728 249L828 132L866 249Z", "#fbb06d")
            + path("M769 249L826 148L817 249Z", "#191930"),
    };
    const subject = subjects[name]();
    const stops = [0, 0.34, 0.55, 0.77];

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 360" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="sky" x2="0" y2="1">${palettes[name].map((color, index) => `<stop offset="${stops[index]}" stop-color="${color}"/>`).join("")}</linearGradient>
<radialGradient id="glow"><stop stop-color="#ffe4a3" stop-opacity=".66"/><stop offset="1" stop-color="#ffce8c" stop-opacity="0"/></radialGradient>
<linearGradient id="lake" x2="0" y2="1"><stop stop-color="#b58382"/><stop offset="1" stop-color="#1b304a"/></linearGradient>
<path id="pine" d="M-2 0v-13L-23-9l10-11-8 1 11-13-10 2 11-15-6 2 9-17-5 2 8-20-2 2L0-100l6 28-3-3 9 20-6-4 11 19-7-2 12 16-9-3 11 14-9-2 8 9-20-5V0Z"/></defs>
${path("M0 0h1200v360H0z", "url(#sky)")}
<circle cx="766" cy="122" r="205" fill="url(#glow)"/><circle cx="766" cy="122" r="64" fill="#ffe5ae"/>
<g fill="#ffedc8">${repeat(156, () => `<circle cx="${n(random() * 1200)}" cy="${n(random() * 165)}" r="${n(0.4 + random())}" opacity="${n(0.25 + random() * 0.7)}"/>`)}</g>
<g fill="#ffe2d3" fill-opacity=".14">${repeat(24, () => `<path d="M${n(random() * 1100)} ${n(90 + random() * 128)}l54 -3 26 -6 15 3 29 -2 70 8z"/>`)}</g>
${path("M0 243L400 137 472 183 571 103 596 133 608 127 703 228 740 191 776 225 961 155 977 165 1035 94 1055 127 1067 120 1189 213 1200 204V345H0Z", "#434b71")}
${path("M469 186L571 103 551 141 551 130 519 160 525 150ZM909 224L1035 94 1009 160 1005 147 983 179 985 164ZM1035 94L1056 127 1067 120 1108 155 1070 137 1055 151Z", "#edb6aa")}
${path("M0 140L430 125 526 208 563 180 701 262 829 245 970 211 1024 168 1047 189 1156 109 1200 129V295H0Z", "#303e60")}
${path("M0 269H1200V360H0Z", "url(#lake)")}
<g fill="#ffcf93" fill-opacity=".31">${repeat(69, () => `<path d="M${n(560 + random() * 412)} ${n(270 + random() * 90)}h${n(12 + random() * 67)}l-20 1z"/>`)}</g>
${subject}
${path("M640 271L711 259 732 244 758 242 772 221 814 218 841 232 861 231 895 216 932 220 947 244 983 256 1061 272Z", "#101b30")}
${path("M823 220L771 234 763 252 718 263 749 247 765 220ZM843 231L806 248 794 271 769 271 796 246Z", "#30334d")}
${repeat(60, (index) => { const x = index < 30 ? 670 + random() * 125 : 934 + random() * 131; return pine(x, 268 - Math.max(0, 115 - Math.abs(858 - x)) * 0.36, 12 + random() * 42, "#12203a"); })}
${path("M0 215L450 186 601 253 652 295 795 360H0ZM860 360L968 301 1013 290 1132 207 1200 190V360Z", "#0a1525")}
${repeat(108, (index) => { const x = index < 54 ? 370 + random() * 338 : 962 + random() * 250; return pine(x, x < 750 ? 329 - (710 - x) * 0.47 : 328 - (x - 947) * 0.54, 20 + random() * 85, "#0a1525"); })}
${pine(1134, 343, 280, "#07101f")}${pine(1082, 358, 191, "#07101f")}${pine(529, 350, 236, "#07101f")}
<g stroke="#1d233a" fill="none" stroke-width="2">${repeat(7, (index) => `<path d="M${635 + index * 17} ${n(114 + Math.sin(index) * 16 - index * 6)}q5 1 8 6q2-6 9-8"/>`)}</g>
</svg>
`;
}

for (const [index, name] of ["castle", "lighthouse", "camp"].entries()) {
    const target = fileURLToPath(new URL(`../public/scenes/${name}.svg`, import.meta.url));
    writeFileSync(target, scene(name, 123 + index * 99));
}
