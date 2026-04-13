import { appendRecommendation } from "../utils/toolRecommendations.js";
import { fetchVersionList, normalizeVersion, getLatestActiveVersion } from "../services/docsVersionService.js";

export async function getDocsSearchContent(args = {}) {
  try {
    const { keyword, lang = 'zh', version } = args;
    
    if (!keyword) {
      return `搜索失败：缺少必要参数 keyword。`;
    }

    if (!['zh', 'en'].includes(lang)) {
      return `搜索失败：lang 参数必须是 zh 或 en。`;
    }

    let usedVersion;
    if (version) {
      usedVersion = normalizeVersion(version);
    } else {
      usedVersion = await getLatestActiveVersion();
    }

    const url = `https://docs.openeuler.openatom.cn/api-search/search/sort/docs`;
    const requestBody = { 
      keyword, 
      lang,
      version: usedVersion,
      page: 1,
    };

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "origin": "https://docs.openeuler.openatom.cn",
        "referer": "https://docs.openeuler.openatom.cn"
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(15000),
    });

    if (response.ok) {
      const data = await response.json();

      const sections = [];
      sections.push(`
╔════════════════════════════════════════════════════════════╗
║  openEuler 文档搜索结果                                   ║
╚════════════════════════════════════════════════════════════╝`);

      sections.push(`\n搜索词: ${keyword}`);
      sections.push(`语言: ${lang === 'zh' ? '中文' : '英文'}`);
      sections.push(`版本: ${usedVersion}${!version ? '（系统自动选择最新活跃版本）' : ''}`);

      if (Array.isArray(data?.obj?.records)) {
        sections.push(`\n共找到 ${data.obj.records.length} 个搜索结果\n`);

        const displayCount = Math.min(data.obj.records.length, 10);
        
        for (let i = 0; i < displayCount; i++) {
          const item = data.obj.records[i];
          const cleanTitle = item.title ? item.title.replace(/<[^>]*>/g, '') : '无标题';
          const cleanContent = item.textContent ? item.textContent.replace(/<[^>]*>/g, '').substring(0, 200) + '...' : '无内容';
          
          const docUrl = `https://docs.openeuler.openatom.cn/${item.path}.html`;

          sections.push(`\n【结果 ${i + 1}】`);
          sections.push(`  标题: ${cleanTitle}`);
          sections.push(`  内容: ${cleanContent}`);
          sections.push(`  版本: ${item.version || '未知'}`);
          sections.push(`  链接: ${docUrl}`);
        }
        
        if (data.obj.records.length > displayCount) {
          sections.push(`\n... 还有 ${data.obj.records.length - displayCount} 个结果未显示`);
        }
      } else {
        sections.push(`\n未找到搜索结果或返回数据格式不正确。`);
      }

      sections.push(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
      sections.push(`查询时间: ${new Date().toLocaleString('zh-CN')}`);
      sections.push(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);

      let result = sections.join("\n");
      result = appendRecommendation(result, "get_docs_search_content", { keyword });
      return result;
    } else {
      return `搜索文档时 API 返回错误状态码：${response.status}`;
    }
  } catch (e) {
    if (e.name === "AbortError") {
      return `网络请求超时，请稍后重试。`;
    }
    return `搜索文档时发生错误：${e.message}`;
  }
}

export const toolDefinition = {
  name: "get_docs_search_content",
  description: `搜索 openEuler 官方文档内容，包含安装指南、迁移工具、故障排查、技术特性等。

**使用场景：**
- 迁移工具使用：x2openEuler、CentOS 迁移、升级迁移、兼容性评估
- 故障排查：安装失败、启动异常、配置错误、运行报错、性能问题
- 环境部署：内网环境、离线安装、最小化安装、特殊硬件部署
- 系统配置：网络配置、存储管理、安全加固、防火墙、SELinux
- 软件管理：DNF/YUM 使用、软件包安装、仓库配置
- 服务搭建：Web 服务器、数据库、容器、虚拟化、Kubernetes
- 内核特性：调度器、内存管理、文件系统、内核参数调优
- 性能调优：CPU 调优、内存优化、磁盘性能、网络性能
- 安全特性：安全加固、漏洞修复、加密配置、认证机制
- 项目工具：A-Ops、SysOM、Stratovirt、iSulad 等使用指南

**参数说明：**
- keyword: 搜索关键词（必填），支持中英文
- version: 版本号（可选），不指定时自动获取最新版本
- lang: 语言，zh 或 en（默认 zh）

**返回信息：**
- 搜索结果列表（标题、摘要、链接）
- 文档链接可直接访问查看完整内容

**示例问题：**
- "x2openEuler 安装失败怎么办？"
- "CentOS 迁移到 openEuler 的详细步骤"
- "内网环境如何部署 openEuler？"
- "如何配置防火墙？"
- "openEuler 性能调优最佳实践"`,
  inputSchema: {
    type: "object",
    properties: {
      keyword: {
        type: "string",
        description: "搜索关键词（必填）。可以是工具名称、技术术语、问题描述等。支持中英文。"
      },
      lang: {
        type: "string",
        description: "搜索语言：zh（中文，默认）或 en（英文）。",
        enum: ["zh", "en"],
        default: "zh"
      },
      version: {
        type: "string",
        description: "文档版本号（可选）。不指定时系统自动获取最新版本。"
      }
    },
    required: ["keyword"]
  },
};