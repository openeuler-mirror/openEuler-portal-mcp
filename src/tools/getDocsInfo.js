import { resolveVersion, checkLlmsTxtExists } from "../services/docsVersionService.js";
import { appendRecommendation } from "../utils/toolRecommendations.js";

const BASE_DOCS_URL = "https://docs.openeuler.openatom.cn/docs";
const BASE_PAGE_URL = "https://docs.openeuler.openatom.cn";

const DOC_CACHE_DURATION = 30 * 60 * 1000;
const docCache = new Map();

export async function getDocsInfo(query, version = null) {
  try {
    const resolvedVersion = await resolveVersion(version);
    
    const hasLlmsTxt = await checkLlmsTxtExists(resolvedVersion);
    if (!hasLlmsTxt) {
      let result = `
╔════════════════════════════════════════════════════════════╗
║  openEuler 文档搜索结果                                   ║
╠════════════════════════════════════════════════════════════╣
║  搜索关键词: ${query}
║  文档版本: ${resolvedVersion}
╚════════════════════════════════════════════════════════════╝

该版本暂不支持此搜索方式，建议使用 get_docs_search_content 工具进行搜索，或尝试其他版本。`;
      result = appendRecommendation(result, "get_docs_info", { keyword: query });
      return result;
    }
    
    let result = await searchDocuments(query, resolvedVersion);
    result = appendRecommendation(result, "get_docs_info", { keyword: query });
    return result;
  } catch (e) {
    if (e.name === "AbortError") {
      return "文档搜索请求超时，请稍后重试或访问 https://docs.openeuler.openatom.cn/ 查看 openEuler 相关文档。";
    }
    return `文档搜索发生错误：${e.message}\n请访问 https://docs.openeuler.openatom.cn/ 查看 openEuler 相关文档。`;
  }
}

async function searchDocuments(query, version) {
  const txtUrl = `${BASE_DOCS_URL}/${version}/llms.txt`;
  const response = await fetch(txtUrl, { signal: AbortSignal.timeout(15000) });
  
  if (!response.ok) {
    return `无法获取文档索引（HTTP ${response.status}），建议使用 get_docs_search_content 工具搜索。`;
  }
  
  const content = await response.text();
  const lines = content.split("\n");
  const keywords = query.toLowerCase().split(/\s+/).filter(k => k.length > 0);
  
  const matchedDocs = [];
  const seenUrls = new Set();
  
  for (const line of lines) {
    const lineLower = line.toLowerCase();
    let matchScore = 0;
    
    for (const keyword of keywords) {
      if (lineLower.includes(keyword)) matchScore++;
    }
    
    if (matchScore > 0 && line.includes(".md")) {
      const urlMatch = line.match(/\(([^)]+\.md)\)/);
      if (urlMatch) {
        const docUrl = urlMatch[1];
        if (!seenUrls.has(docUrl)) {
          seenUrls.add(docUrl);
          const titleMatch = line.match(/\[([^\]]+)\]/);
          matchedDocs.push({
            title: titleMatch ? titleMatch[1] : "未知标题",
            url: docUrl,
            score: matchScore,
            fullUrl: `${BASE_PAGE_URL}${docUrl}`
          });
        }
      }
    }
  }
  
  matchedDocs.sort((a, b) => b.score - a.score);
  
  if (matchedDocs.length === 0) {
    return formatNoResults(query, version);
  }
  
  const topDocs = matchedDocs.slice(0, 5);
  const deepResults = [];
  
  for (const doc of topDocs) {
    try {
      const docContent = await fetchDocumentContent(doc.fullUrl);
      if (docContent) {
        const matches = searchInDocument(docContent, keywords, doc.fullUrl);
        deepResults.push(...matches);
      }
    } catch (e) {
      continue;
    }
  }
  
  return formatResults(query, version, matchedDocs, deepResults, keywords.length);
}

async function fetchDocumentContent(docUrl) {
  if (docCache.has(docUrl)) {
    const cached = docCache.get(docUrl);
    if (Date.now() < cached.expiry) {
      return cached.content;
    }
  }
  
  const response = await fetch(docUrl, { signal: AbortSignal.timeout(15000) });
  
  if (!response.ok) return null;
  
  const content = await response.text();
  docCache.set(docUrl, { content, expiry: Date.now() + DOC_CACHE_DURATION });
  
  return content;
}

function searchInDocument(content, keywords, docUrl) {
  const lines = content.split("\n");
  const results = [];
  const seenSections = new Set();
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineLower = line.toLowerCase();
    
    let matchScore = 0;
    const matchedKeywords = [];
    
    for (const keyword of keywords) {
      if (lineLower.includes(keyword)) {
        matchScore++;
        matchedKeywords.push(keyword);
      }
    }
    
    if (matchScore > 0) {
      let start = i;
      let end = i;
      
      while (start > 0 && lines[start - 1].trim() !== "" && !lines[start - 1].match(/^#{1,6}\s/)) {
        start--;
        if (i - start > 8) break;
      }
      
      while (end < lines.length - 1 && lines[end + 1].trim() !== "" && !lines[end + 1].match(/^#{1,6}\s/)) {
        end++;
        if (end - i > 8) break;
      }
      
      const sectionId = `${start}-${end}`;
      if (!seenSections.has(sectionId)) {
        seenSections.add(sectionId);
        const context = lines.slice(start, end + 1).join("\n").trim();
        
        results.push({
          url: docUrl,
          content: context.substring(0, 500),
          score: matchScore,
          keywords: matchedKeywords,
          lineNumber: start + 1
        });
      }
    }
  }
  
  return results;
}

function formatResults(query, version, matchedDocs, deepResults, keywordCount) {
  let result = `
╔════════════════════════════════════════════════════════════╗
║  openEuler 文档搜索结果                                   ║
╠════════════════════════════════════════════════════════════╣
║  搜索关键词: ${query}
║  文档版本: ${version}
║  找到匹配: ${matchedDocs.length} 个相关文档
╚════════════════════════════════════════════════════════════╝

`;

  const displayDocs = matchedDocs.slice(0, 10);
  
  for (let i = 0; i < displayDocs.length; i++) {
    const doc = displayDocs[i];
    result += `【文档 ${i + 1}】\n`;
    result += `   标题: ${doc.title}\n`;
    result += `   链接: ${doc.fullUrl}\n\n`;
  }
  
  if (deepResults.length > 0) {
    result += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
    result += `相关内容片段：\n\n`;
    
    const topContent = deepResults.slice(0, 5);
    for (let i = 0; i < topContent.length; i++) {
      const r = topContent[i];
      result += `【片段 ${i + 1}】\n`;
      result += `${r.content}\n\n`;
    }
  }
  
  result += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
  result += `显示前 ${displayDocs.length} 个文档（共 ${matchedDocs.length} 个匹配）\n`;
  result += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`;
  
  return result;
}

function formatNoResults(query, version) {
  return `
╔════════════════════════════════════════════════════════════╗
║  openEuler 文档搜索结果                                   ║
╠════════════════════════════════════════════════════════════╣
║  搜索关键词: ${query}
║  文档版本: ${version}
║  找到匹配: 0 个文档
╚════════════════════════════════════════════════════════════╝

未在文档中找到与 "${query}" 相关的信息。

建议：
1. 尝试使用不同的关键词
2. 使用更通用的术语
3. 使用 get_docs_search_content 工具进行搜索
4. 访问 https://docs.openeuler.openatom.cn/ 查看完整文档`;
}

export const toolDefinition = {
  name: "get_docs_info",
  description: `搜索 openEuler 官方文档，查找相关文档页面和内容。

**使用场景：**
- 搜索 openEuler 的技术特性和功能
- 查找特定技术的文档说明
- 了解 openEuler 的项目和工具使用方法
- 搜索技术术语、配置说明、命令使用等

**参数说明：**
- query: 搜索关键词（支持多个关键词，空格分隔）
- version: 文档版本（可选），不指定时使用最新版本

**返回信息：**
- 匹配文档的标题和链接
- 文档正文中的相关内容片段

**示例问题：**
- "搜索 AOps 智能定位的使用方法"
- "查找内核热升级的配置步骤"
- "如何配置 iSulad 容器引擎"
- "openEuler 防火墙配置指南"`,
  inputSchema: {
    type: "object",
    required: ["query"],
    properties: {
      query: {
        type: "string",
        description: "搜索关键词，支持多个关键词（空格分隔）"
      },
      version: {
        type: "string",
        description: "文档版本（可选），如 24.03_LTS_SP3"
      }
    }
  }
};