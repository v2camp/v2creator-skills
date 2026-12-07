export interface LintHit {
  pattern: string;
  category: string;
  line: number;
}

const RULES: ReadonlyArray<{ category: string; pattern: RegExp; label: string }> = [
  { category: "套话起承", pattern: /综上所述|值得注意的是|首先[^。]{0,20}其次[^。]{0,20}最后/g, label: "综上/首先其次最后" },
  { category: "空转判断", pattern: /说白了|这意味着|本质上|换句话说/g, label: "空转判断词" },
  { category: "教科书开头", pattern: /在当今[^。]{0,30}的时代|随着[^。]{0,30}的发展/g, label: "教科书式开头" },
  { category: "空泛专名", pattern: /某\s?AI\s?工具|某个模型|相关技术/g, label: "空泛专名" },
];

export function lintWriting(text: string): LintHit[] {
  const hits: LintHit[] = [];
  const lines = text.split("\n");

  for (const rule of RULES) {
    for (let i = 0; i < lines.length; i++) {
      rule.pattern.lastIndex = 0;
      const line = lines[i]!;
      let match: RegExpExecArray | null;
      while ((match = rule.pattern.exec(line)) !== null) {
        hits.push({ pattern: match[0], category: rule.category, line: i + 1 });
      }
    }
  }

  return hits.sort((a, b) => a.line - b.line);
}
