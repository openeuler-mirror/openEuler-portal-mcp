let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  }
}

const MOCK_VERSIONS_DATA = [
  { label: "24.03 LTS SP3", value: "24.03_LTS_SP3", eom: false, branch: "stable-24.03_LTS_SP3" },
  { label: "24.03 LTS", value: "24.03_LTS", eom: false, branch: "stable2-24.03_LTS" },
  { label: "22.03 LTS SP4", value: "22.03_LTS_SP4", eom: false, branch: "stable-22.03_LTS_SP4" },
  { label: "20.03 LTS", value: "20.03_LTS", eom: true, branch: "stable2-20.03_LTS" }
];

const MOCK_LLMS_TXT_CONTENT = `
# openEuler 文档中心

## Table of Contents

- [安装指导](/zh/docs/24.03_LTS_SP3/server/installation/installation_guide.md)
- [AOps 智能定位框架使用手册](/zh/docs/24.03_LTS_SP3/server/aops/aops_intelligent_positioning_framework_user_manual.md)
- [内核热升级](/zh/docs/24.03_LTS_SP3/server/maintenance/kernel_live_upgrade/kernel_live_upgrade.md)
`;

const MOCK_DOC_CONTENT = `# AOps 智能定位框架使用手册

## 1. 智能定位

AOps项目的智能定位策略采用内置网络诊断应用作为模板。

### 1.1 工作流列表页面

支持操作：
* 查看当前工作流列表
* 查看当前应用列表

## 2. 配置溯源

配置溯源用于对目标主机配置文件内容的变动进行检测记录。
`;

function createMockFetch(mockData, status = 200, mockLlmsTxt = null, mockDocContent = null) {
  return function(url, options) {
    if (url.includes("docs-version.json")) {
      return Promise.resolve({
        ok: status === 200,
        status,
        json: () => Promise.resolve(mockData)
      });
    }
    if (url.includes("llms.txt") && mockLlmsTxt) {
      return Promise.resolve({
        ok: true,
        status: 200,
        text: () => Promise.resolve(mockLlmsTxt)
      });
    }
    if (url.includes(".md") && mockDocContent) {
      return Promise.resolve({
        ok: true,
        status: 200,
        text: () => Promise.resolve(mockDocContent)
      });
    }
    if (url.includes("llms.txt")) {
      return Promise.resolve({
        ok: url.includes("24.03") || url.includes("22.03"),
        status: url.includes("24.03") || url.includes("22.03") ? 200 : 404
      });
    }
    return Promise.resolve({
      ok: false,
      status: 404
    });
  };
}

async function testFetchVersionList() {
  console.log("\n【测试 1】获取版本列表");
  
  const originalFetch = global.fetch;
  global.fetch = createMockFetch(MOCK_VERSIONS_DATA);
  
  try {
    const { fetchVersionList } = await import("../src/services/docsVersionService.js");
    const versions = await fetchVersionList();
    
    assert(Array.isArray(versions), "返回数组格式");
    assert(versions.length === 4, "返回 4 个版本");
    assert(versions[0].value === "24.03_LTS_SP3", "包含正确的版本号");
  } finally {
    global.fetch = originalFetch;
  }
}

async function testVersionCaching() {
  console.log("\n【测试 2】版本列表缓存");
  
  const originalFetch = global.fetch;
  global.fetch = createMockFetch(MOCK_VERSIONS_DATA);
  
  try {
    const { fetchVersionList, clearCache } = await import("../src/services/docsVersionService.js");
    
    clearCache();
    
    const firstCall = await fetchVersionList();
    
    const secondCall = await fetchVersionList();
    
    assert(firstCall === secondCall, "缓存生效，第二次调用返回相同数据");
    
    clearCache();
    
    const thirdCall = await fetchVersionList();
    
    assert(thirdCall.length === 4, "清除缓存后可以重新获取数据");
  } finally {
    global.fetch = originalFetch;
  }
}

async function testNormalizeVersion() {
  console.log("\n【测试 3】版本号规范化");
  
  try {
    const { normalizeVersion } = await import("../src/services/docsVersionService.js");
    
    assert(normalizeVersion("24.03 LTS SP3") === "24.03_LTS_SP3", "空格替换为下划线");
    assert(normalizeVersion("24.03_LTS_SP3") === "24.03_LTS_SP3", "已有下划线保持不变");
    assert(normalizeVersion(null) === null, "null 返回 null");
    assert(normalizeVersion("") === "", "空字符串返回空");
  } catch (e) {
    assert(false, `测试失败: ${e.message}`);
  }
}

async function testGetLatestActiveVersion() {
  console.log("\n【测试 4】获取最新活跃版本");
  
  const originalFetch = global.fetch;
  global.fetch = createMockFetch(MOCK_VERSIONS_DATA);
  
  try {
    const { getLatestActiveVersion, clearCache } = await import("../src/services/docsVersionService.js");
    
    clearCache();
    
    const latest = await getLatestActiveVersion();
    
    assert(latest === "24.03_LTS_SP3", "返回最新非 EOM 版本");
  } finally {
    global.fetch = originalFetch;
  }
}

async function testResolveVersion() {
  console.log("\n【测试 5】版本解析");
  
  const originalFetch = global.fetch;
  global.fetch = createMockFetch(MOCK_VERSIONS_DATA);
  
  try {
    const { resolveVersion, clearCache } = await import("../src/services/docsVersionService.js");
    
    clearCache();
    
    const explicit = await resolveVersion("22.03 LTS SP4");
    assert(explicit === "22.03_LTS_SP4", "显式指定版本被规范化");
    
    clearCache();
    
    const auto = await resolveVersion(null);
    assert(auto === "24.03_LTS_SP3", "自动选择最新活跃版本");
  } finally {
    global.fetch = originalFetch;
  }
}

async function testCheckLlmsTxtExists() {
  console.log("\n【测试 6】检查 llms.txt 存在");
  
  const originalFetch = global.fetch;
  global.fetch = createMockFetch(MOCK_VERSIONS_DATA);
  
  try {
    const { checkLlmsTxtExists } = await import("../src/services/docsVersionService.js");
    
    const exists = await checkLlmsTxtExists("24.03_LTS_SP3");
    assert(exists === true, "24.03 版本有 llms.txt");
    
    const notExists = await checkLlmsTxtExists("20.03_LTS");
    assert(notExists === false, "20.03 版本没有 llms.txt");
  } finally {
    global.fetch = originalFetch;
  }
}

async function testGetVersionsWithLlmsTxt() {
  console.log("\n【测试 7】获取支持深度搜索的版本列表");
  
  try {
    const { getVersionsWithLlmsTxt } = await import("../src/services/docsVersionService.js");
    
    const versions = getVersionsWithLlmsTxt();
    
    assert(Array.isArray(versions), "返回数组格式");
    assert(versions.includes("24.03_LTS_SP3"), "包含 24.03_LTS_SP3");
    assert(versions.includes("22.03_LTS_SP4"), "包含 22.03_LTS_SP4");
    assert(!versions.includes("20.03_LTS"), "不包含旧版本 20.03_LTS");
  } catch (e) {
    assert(false, `测试失败: ${e.message}`);
  }
}

async function testNetworkTimeout() {
  console.log("\n【测试 8】网络超时处理");
  
  const abortError = new Error("The operation was aborted");
  abortError.name = "AbortError";
  
  const originalFetch = global.fetch;
  global.fetch = () => Promise.reject(abortError);
  
  try {
    const { fetchVersionList, clearCache } = await import("../src/services/docsVersionService.js");
    
    clearCache();
    
    const result = await fetchVersionList();
    
    assert(Array.isArray(result) && result.length === 0, "超时时返回空数组");
  } finally {
    global.fetch = originalFetch;
  }
}

async function runAllTests() {
  console.log("==========================================");
  console.log(" docsVersionService 服务模块单元测试");
  console.log("==========================================");
  
  const tests = [
    testFetchVersionList,
    testVersionCaching,
    testNormalizeVersion,
    testGetLatestActiveVersion,
    testResolveVersion,
    testCheckLlmsTxtExists,
    testGetVersionsWithLlmsTxt,
    testNetworkTimeout,
  ];
  
  for (const test of tests) {
    try {
      await test();
    } catch (e) {
      console.error(`  ❌ 测试异常: ${e.message}`);
      failed++;
    }
  }
  
  console.log("\n==========================================");
  console.log(` 测试结果: ${passed} 通过, ${failed} 失败`);
  console.log("==========================================");
  
  if (failed > 0) process.exit(1);
}

runAllTests().catch((e) => {
  console.error("测试运行失败:", e);
  process.exit(1);
});