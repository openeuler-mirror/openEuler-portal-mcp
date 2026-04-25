# openEuler Portal MCP 项目架构图

## 整体架构

```mermaid
flowchart TB
    subgraph Client["AI 客户端"]
        C1["Claude Code"] ~~~ C2["Cursor"] ~~~ C3["VS Code"] ~~~ C4["Claude Desktop"] ~~~ C5["Others"]
    end

    subgraph MCP["MCP 协议层"]
        SDK["@modelcontextprotocol/sdk"]
    end

    subgraph Transport["传输层 (双模式)"]
        T1["Stdio Transport<br/>本地 IDE 连接"] ~~~ T2["SSE Transport<br/>远程 HTTP 连接"]
    end

    subgraph Core["项目核心层"]
        R1["工具注册中心<br/>tools[], toolHandlers{}"] ~~~ R2["请求路由分发<br/>参数解析、错误处理"]
    end

    subgraph Services["服务层"]
        S1["docsVersionService.js<br/>版本管理、15分钟缓存共享"]
    end

    subgraph Utils["辅助工具层"]
        U1["formatHelpers.js<br/>输出格式化"] ~~~ U2["toolRecommendations.js<br/>智能推荐系统"]
    end

    subgraph Tools["工具层 (21个)"]
        subgraph Query["查询类 (19个)"]
            Q1["get_sig_info"]
            Q2["get_cve_info"]
            Q3["get_docs_info<br/>联合搜索入口"]
            Q4["get_docs_search_content<br/>文档全文搜索"]
            Q5["get_package_info"]
            Q6["get_issue_info"]
            Q7["get_pull_request_info"]
            Q8["其他查询工具..."]
        end
        subgraph Action["操作类 (2个)"]
            A1["execute_user_operation<br/>需 OPENEULER_TOKEN"]
            A2["execute_forum_operation<br/>需 FORUM_TOKEN"]
        end
        Query ~~~ Action
    end

    subgraph Origins["信息来源（包含APIs、静态数据、结构化数据等）"]
        O1["官网"] ~~~ O2["软件中心"] ~~~ O3["文档中心"] ~~~ O4["论坛"] ~~~ O5["QuickIssue"] ~~~ O6["Others"]
    end

    Client --> MCP
    MCP --> Transport
    Transport --> Core
    Core --> Services
    Core --> Tools
    Core --> Utils
    Services --> Tools
    Utils --> Tools
    Tools --> Origins
```

## 数据源架构

```mermaid
flowchart LR
    subgraph Tools["工具层"]
        T1["查询工具<br/>19个"]
        T2["操作工具<br/>2个"]
    end

    subgraph APIs["外部 API/数据源"]
        subgraph Portal["openEuler 门户 API"]
            P1["api-sig/sigs"]
            P2["api-cve/cves"]
            P3["api-download"]
            P4["api-compatibility"]
            P5["api-meeting"]
            P6["api-showcase"]
            P7["api-oeep"]
            P8["api-search"]
        end

        subgraph Software["软件中心"]
            S1["CLA 查询"]
            S2["会议管理"]
            S3["Token 验证"]
        end

        subgraph EasySoftware["EasySoftware"]
            E1["软件包列表"]
            E2["软件包详情"]
            E3["生命周期"]
        end

        subgraph QuickIssue["QuickIssue"]
            Q1["Issue 列表"]
            Q2["PR 列表"]
            Q3["模糊搜索"]
        end

        subgraph Docs["文档中心"]
            D1["docs-version.json<br/>版本列表"]
            D2["llms.txt<br/>文档目录索引"]
            D3["api-search<br/>文档全文搜索"]
        end

        subgraph GitCode["GitCode / AtomGit"]
            G1["用户活动"]
            G2["Issue 详情"]
            G3["PR 详情"]
        end

        subgraph Forum["论坛"]
            F1["帖子列表"]
            F2["帖子详情"]
            F3["发布评论"]
        end
    end

    T1 --> Portal
    T1 --> EasySoftware
    T1 --> QuickIssue
    T1 --> Docs
    T1 --> GitCode
    T1 --> Forum
    
    T2 --> Software
    T2 --> Forum
```

## 缓存机制详解

```mermaid
flowchart TB
    subgraph CacheTypes["缓存类型"]
        subgraph Shared["共享缓存 (跨工具)"]
            S1["docsVersionService<br/>版本数据缓存"]
            S2["15分钟过期"]
            S3["Map + expiry时间戳"]
            S4["被3个工具共享:<br/>getDocsInfo<br/>getDocsSearchContent<br/>getDocsVersion"]
        end
        
        subgraph Local["工具本地缓存"]
            L1["各工具独立缓存"]
            L2["15分钟过期"]
            L3["Map + expiry时间戳"]
            L4["例如:<br/>getSigInfo<br/>getCveInfo<br/>getPackageInfo<br/>...等18个工具"]
        end
        
        subgraph Long["长期缓存"]
            LO1["executeForumOperation<br/>用户信息缓存"]
            LO2["24小时过期"]
            LO3["减少 Token 校验频率"]
        end
    end
    
    subgraph CacheFlow["缓存流程"]
        CF1["请求到达"]
        CF2["检查缓存"]
        CF3{"缓存存在且未过期?"}
        CF4["返回缓存数据"]
        CF5["发起 API 请求"]
        CF6["更新缓存"]
        CF7["返回新数据"]
        
        CF1 --> CF2 --> CF3
        CF3 -->|是| CF4
        CF3 -->|否| CF5 --> CF6 --> CF7
    end
    
    Shared --> CacheFlow
    Local --> CacheFlow
    Long --> CacheFlow
```

## Token 操作流程

```mermaid
flowchart TB
    subgraph UserOp["execute_user_operation"]
        subgraph TokenCheck["Token 校验"]
            TC1["检查 OPENEULER_TOKEN"]
            TC2{"Token 存在?"}
            TC3["返回配置指南"]
            TC4["继续执行"]
        end
        
        subgraph Operations["支持的操作"]
            O1["check_cla<br/>CLA 签署状态"]
            O2["check_sig_groups<br/>SIG 组身份"]
            O3["check_my_meetings<br/>我参加的会议"]
            O4["create_meeting<br/>创建会议"]
            O5["cancel_meeting<br/>取消会议"]
            O6["cancel_sub_meeting<br/>取消子会议"]
        end
        
        subgraph TokenAPI["Token API 调用"]
            TA1["软件包平台 API<br/>software-pkg.openeuler.org"]
            TA2["会议系统 API<br/>api-meeting-v2"]
            TA3["Token 验证<br/>返回 403 表示无效"]
        end
        
        TC1 --> TC2
        TC2 -->|否| TC3
        TC2 -->|是| TC4 --> Operations --> TokenAPI
    end
    
    subgraph ForumOp["execute_forum_operation"]
        subgraph ForumToken["Token 校验"]
            FT1["检查 FORUM_TOKEN"]
            FT2{"Token 存在?"}
            FT3["返回配置指南"]
            FT4["validate_token<br/>校验 Token"]
            FT5["缓存用户信息<br/>24小时"]
        end
        
        subgraph ForumOps["支持的操作"]
            FO1["validate_token<br/>校验 Token"]
            FO2["get_user_actions<br/>用户行为记录"]
            FO3["create_post<br/>发布评论"]
        end
        
        subgraph ForumAPI["论坛 API"]
            FA1["forum.openeuler.org"]
            FA2["session/current.json<br/>获取用户信息"]
            FA3["posts.json<br/>发布评论"]
            FA4["user_actions.json<br/>查询行为"]
        end
        
        FT1 --> FT2
        FT2 -->|否| FT3
        FT2 -->|是| FT4 --> FT5 --> ForumOps --> ForumAPI
    end
    
    UserOp --> RecSys["推荐系统"]
    ForumOp --> RecSys
```

## 联合搜索机制

```mermaid
flowchart TB
    subgraph UserQuery["用户查询"]
        Q["用户: 查询防火墙配置文档"]
    end
    
    subgraph AISelect["AI 工具选择"]
        A1["分析关键词意图"]
        A2["识别为文档查询"]
        A3["选择文档类工具"]
    end
    
    subgraph DocsInfo["getDocsInfo 联合搜索"]
        D1["获取最新版本<br/>docsVersionService.getLatestActiveVersion()"]
        D2{"版本有 llms.txt?"}
        D3["第一阶段: llms.txt 目录搜索<br/>fetchDocsIndex()"]
        D4["匹配目录条目"]
        D5["第二阶段: 获取文档正文<br/>fetchDocContent()"]
        D6["全文匹配关键词"]
        D7["直接使用文档搜索 API<br/>fallback"]
        
        D2 -->|是| D3 --> D4 --> D5 --> D6
        D2 -->|否| D7
    end
    
    subgraph DocsSearch["getDocsSearchContent 全文搜索"]
        DS1["获取最新版本"]
        DS2["调用文档搜索 API"]
        DS3["返回匹配片段"]
        
        DS1 --> DS2 --> DS3
    end
    
    subgraph Combined["结果综合"]
        C1["目录匹配结果<br/>结构化、精确"]
        C2["全文搜索结果<br/>广泛、片段"]
        C3["合并返回<br/>优先目录结果"]
        
        D6 --> C1
        D7 --> C2
        DS3 --> C2
        C1 --> C3
        C2 --> C3
    end
    
    subgraph Rec["推荐系统"]
        R1["appendRecommendation()"]
        R2["附加相关工具推荐"]
        
        C3 --> R1 --> R2
    end
    
    Q --> A1 --> A2 --> A3 --> DocsInfo
    A3 -.->|"并行或备用"| DocsSearch
    DocsInfo --> Combined
    DocsSearch --> Combined
    Combined --> Rec --> Output["返回用户"]
```

## 推荐链路示例

```mermaid
flowchart LR
    subgraph Query["用户查询链"]
        Q1["用户查询 CVE"]
        Q2["get_cve_info<br/>返回 CVE 详情"]
        Q3["推荐: security_notice, package, docs"]
        
        Q1 --> Q2 --> Q3
    end
    
    subgraph Follow1["第一次递进"]
        F1["用户: 查看安全公告"]
        F2["get_security_notice_info<br/>返回公告详情"]
        F3["推荐: cve, bug, package"]
        
        Q3 --> F1 --> F2 --> F3
    end
    
    subgraph Follow2["第二次递进"]
        FF1["用户: 查看软件包"]
        FF2["get_package_info<br/>返回软件包详情"]
        FF3["推荐: cve, docs, forum"]
        
        F3 --> FF1 --> FF2 --> FF3
    end
    
    subgraph Follow3["第三次递进"]
        FFF1["用户: 查看文档"]
        FFF2["get_docs_search_content<br/>返回使用文档"]
        FFF3["推荐: forum, sig, package"]
        
        FF3 --> FFF1 --> FFF2 --> FFF3
    end
    
    subgraph Follow4["第四次递进"]
        FFFF1["用户: 查看论坛讨论"]
        FFFF2["get_forum_info<br/>返回社区经验"]
        FFFF3["推荐: docs, sig, portal"]
        
        FFF3 --> FFFF1 --> FFFF2 --> FFFF3
    end
    
    Query --> Follow1 --> Follow2 --> Follow3 --> Follow4
```

## 典型查询流程（含推荐）

```mermaid
sequenceDiagram
    participant U as 用户
    participant CC as Claude Code<br/>AI 决策层
    participant MCP as MCP Server
    participant Tool as 查询工具
    participant Cache as 缓存层
    participant API as 外部 API
    participant Rec as 推荐系统
    
    rect rgb(240, 248, 255)
        Note over U,CC: 查询: openEuler SIG 信息
        U->>CC: "有哪些 SIG?"
        CC->>MCP: get_sig_info()
        MCP->>Tool: 调用 getSigInfo
        
        Tool->>Cache: 检查缓存
        Cache-->>Tool: 缓存未过期
        
        Tool-->>MCP: 返回 SIG 列表
        Tool->>Rec: appendRecommendation(result, "get_sig_info")
        Rec-->>Tool: 附加推荐
        
        MCP-->>CC: SIG 列表 + 推荐
        CC-->>U: 【SIG列表】<br/>✓ Infrastructure<br/>✓ Kernel<br/>...<br/>━━━━━━━━━━━━━━━━━━<br/>💡 相关工具推荐：<br/>- 如需会议安排 → get_meeting_info<br/>- 如需组织架构 → get_organization_info
    end
    
    rect rgb(255, 250, 240)
        Note over U,CC: 递进查询: 查看 SIG 会议
        U->>CC: "Infrastructure SIG 的会议?"
        CC->>MCP: get_meeting_info(sig="Infrastructure")
        MCP->>Tool: 调用 getMeetingInfo
        
        Tool->>API: fetch 会议 API
        API-->>Tool: 会议列表
        
        Tool->>Rec: appendRecommendation()
        Rec-->>Tool: 附加推荐
        
        MCP-->>CC: 会议列表 + 推荐
        CC-->>U: 【会议列表】<br/>━━━━━━━━━━━━━━━━━━<br/>💡 相关工具推荐：<br/>- 如需 SIG 详情 → get_sig_info<br/>- 如需查询您参加的会议 → execute_user_operation
    end
```

## Token 操作流程示例

```mermaid
sequenceDiagram
    participant U as 用户
    participant CC as Claude Code
    participant MCP as MCP Server
    participant Op as execute_user_operation
    participant Token as Token 验证
    participant API as 外部 API
    participant Rec as 推荐系统
    
    rect rgb(230, 255, 230)
        Note over U,CC: 用户查询 CLA 状态
        U->>CC: "检查我的 CLA 签署状态"
        CC->>MCP: execute_user_operation(operation="check_cla")
        MCP->>Op: 调用
        
        Op->>Token: 检查 OPENEULER_TOKEN
        Token-->>Op: Token 存在
        
        Op->>API: fetch CLA API (带 Token)
        API-->>Op: CLA 状态
        
        Op->>Rec: appendRecommendation()
        Rec-->>Op: 附加推荐
        
        Op-->>MCP: CLA 状态 + 推荐
        MCP-->>CC: 结果
        CC-->>U: 【CLA状态】<br/>✅ 已签署<br/>━━━━━━━━━━━━━━━━━━<br/>💡 相关工具推荐：<br/>- 如需 SIG 身份 → get_sig_info<br/>- 如需会议管理 → get_meeting_info
    end
    
    rect rgb(255, 230, 230)
        Note over U,CC: Token 未配置情况
        U->>CC: "创建会议"
        CC->>MCP: execute_user_operation(operation="create_meeting")
        MCP->>Op: 调用
        
        Op->>Token: 检查 OPENEULER_TOKEN
        Token-->>Op: ❌ Token 不存在
        
        Op-->>MCP: 配置指南
        MCP-->>CC: 未配置提示
        CC-->>U: ⚠️ **未配置 Token**<br/>请先配置 OPENEULER_TOKEN...
    end
```

## 文档查询流程（含缓存）

```mermaid
sequenceDiagram
    participant U as 用户
    participant CC as Claude Code
    participant MCP as MCP Server
    participant Docs as get_docs_search_content
    participant VS as docsVersionService
    participant Cache as 版本缓存
    participant API as 文档 API
    participant Rec as 推荐系统
    
    rect rgb(240, 248, 255)
        Note over U,CC: 首次查询: 触发缓存
        U->>CC: "防火墙配置文档"
        CC->>MCP: get_docs_search_content(keyword="防火墙")
        MCP->>Docs: 调用
        
        Docs->>VS: getLatestActiveVersion()
        VS->>Cache: 检查缓存
        Cache-->>VS: ❌ 缓存不存在
        
        VS->>API: fetch docs-version.json
        API-->>VS: 版本列表
        VS->>VS: 解析、选择最新版本
        VS->>Cache: 存入缓存 (15分钟)
        
        VS-->>Docs: 最新版本号
        Docs->>API: fetch 文档搜索 API
        API-->>Docs: 文档列表
        
        Docs->>Rec: appendRecommendation()
        Rec-->>Docs: 附加推荐
        
        Docs-->>MCP: 结果 + 推荐
        MCP-->>CC: 文档 + 推荐
        CC-->>U: 【防火墙配置文档】<br/>...<br/>💡 推荐查看论坛讨论
    end
    
    rect rgb(255, 250, 240)
        Note over U,CC: 再次查询: 使用缓存
        U->>CC: "网络配置文档"
        CC->>MCP: get_docs_search_content(keyword="网络")
        MCP->>Docs: 调用
        
        Docs->>VS: getLatestActiveVersion()
        VS->>Cache: 检查缓存
        Cache-->>VS: ✓ 缓存存在且未过期
        
        VS-->>Docs: 最新版本号 (缓存)
        Docs->>API: fetch 文档搜索 API
        API-->>Docs: 文档列表
        
        Docs->>Rec: appendRecommendation()
        Docs-->>MCP: 结果 + 推荐
        
        Note right of VS: 省略了 API 调用<br/>使用缓存数据<br/>响应更快
    end
```

## 工具分类

```mermaid
mindmap
    root((openEuler MCP<br/>21个工具))
        查询类 19个
            社区信息
                get_sig_info<br/>SIG信息
                get_organization_info<br/>组织架构
                get_meeting_info<br/>会议信息
                get_showcase_info<br/>用户案例
            安全漏洞
                get_cve_info<br/>CVE漏洞
                get_security_notice_info<br/>安全公告
                get_bug_notice_info<br/>缺陷公告
            软件版本
                get_package_info<br/>软件包
                get_download_info<br/>下载信息
                get_docs_version<br/>文档版本
                get_compatibility_info<br/>兼容性
            文档内容
                get_docs_info<br/>文档检索
                get_docs_search_content<br/>文档搜索
            开发活动
                get_development_info<br/>GitCode活动
                get_issue_info<br/>Issue查询
                get_pull_request_info<br/>PR查询
            社区交流
                get_forum_info<br/>论坛帖子
                get_oeep_info<br/>演进提案
                get_search_info<br/>全站搜索
        操作类 2个
            execute_user_operation<br/>需OPENEULER_TOKEN
                CLA查询
                SIG身份
                会议管理
            execute_forum_operation<br/>需FORUM_TOKEN
                Token验证
                发布评论
                用户行为
```

## 项目优化特性

```mermaid
flowchart LR
    subgraph Features["项目优化特性"]
        F1["模块化架构<br/>分层设计、单一职责"]
        F2["三级缓存机制<br/>共享/本地/长期缓存"]
        F3["100%推荐覆盖<br/>21/21工具智能推荐"]
        F4["联合搜索能力<br/>目录+全文双阶段"]
        F5["安全容错<br/>15秒超时控制"]
        F6["Token 操作支持<br/>用户个性化功能"]
        F7["双传输模式<br/>Stdio本地/SSE远程"]
    end

    subgraph Impl["实现方式"]
        I1["services层共享"]
        I2["Map缓存+15/24小时过期"]
        I3["toolRecommendations全覆盖"]
        I4["getDocsInfo两阶段搜索"]
        I5["AbortSignal.timeout"]
        I6["OPENEULER/FORUM_TOKEN"]
        I7["Stdio/SSE Transport"]
    end

    F1 --> I1
    F2 --> I2
    F3 --> I3
    F4 --> I4
    F5 --> I5
    F6 --> I6
    F7 --> I7
```

## 文件结构

```mermaid
flowchart TB
    subgraph Project["openEuler-portal-mcp/"]
        P1["package.json"]
        P2["README.md"]
        P3["ARCHITECTURE.md"]
        P4["CLAUDE.md"]
        
        subgraph Src["src/"]
            S1["index.js<br/>入口、注册、路由"]
            
            subgraph Services["services/"]
                SS1["docsVersionService.js<br/>共享版本缓存"]
            end
            
            subgraph ToolsDir["tools/ (21个)"]
                T1["getSigInfo.js"]
                T2["getCveInfo.js"]
                T3["getDocsInfo.js"]
                T4["getDocsSearchContent.js"]
                T5["getPackageInfo.js"]
                T6["getIssueInfo.js"]
                T7["getPullRequestInfo.js"]
                T8["executeUserOperation.js"]
                T9["executeForumOperation.js"]
                T10["...其他13个工具"]
            end
            
            subgraph UtilsDir["utils/"]
                U1["formatHelpers.js<br/>输出格式化"]
                U2["toolRecommendations.js<br/>21个工具推荐配置"]
            end
        end
        
        subgraph TestsDir["tests/"]
            TT1["docsVersionService.test.js"]
            TT2["getDocsVersion.test.js"]
            TT3["...其他测试"]
        end
    end
```

## 技术栈

| 层级 | 技术/库 |
|------|--------|
| MCP 协议 | @modelcontextprotocol/sdk |
| 传输层 | StdioServerTransport, SSEServerTransport |
| 运行环境 | Node.js (ES Modules) |
| HTTP 服务 | Node.js http module |
| 外部 API | fetch API + AbortSignal.timeout(15000) |
| 缓存 | 内存缓存 (Map + expiry时间戳, 15/24分钟) |
| 推荐系统 | toolRecommendations.js (21个工具配置) |
| 图表 | Mermaid |

## 环境变量配置

| 变量名 | 用途 | 必需工具 |
|--------|------|----------|
| `OPENEULER_TOKEN` | 用户操作 (CLA、会议) | execute_user_operation |
| `GITCODE_TOKEN` | GitCode API | get_development_info |
| `FORUM_TOKEN` | 论坛操作 | execute_forum_operation |
| `TRANSPORT` | 传输模式 (stdio/sse) | 启动配置 |
| `PORT` | SSE 端口 | SSE 模式 |

---

## 缓存策略详解

| 缓存类型 | 过期时间 | 存储位置 | 共享范围 |
|----------|----------|----------|----------|
| 版本缓存 | 15分钟 | docsVersionService | 3个文档工具共享 |
| 工具缓存 | 15分钟 | 各工具内部 | 单个工具独享 |
| 用户信息缓存 | 24小时 | executeForumOperation | 单个工具独享 |

## 推荐系统配置说明

每个工具的推荐配置包含：
1. **related**: 相关工具列表 (2-4个)
2. **scenarios**: 推荐场景描述 (根据用户上下文动态匹配)

推荐触发时机：
- 工具执行完成后
- 返回结果格式化后
- 通过 `appendRecommendation()` 附加

---

## 改进历史

| 版本 | 改进内容 |
|------|----------|
| v0.0.1-rc.6 | 推荐100%覆盖 (21/21工具) |
| v0.0.1-rc.5 | 添加 docsVersionService 共享缓存 |
| v0.0.1-rc.4 | 创建 ARCHITECTURE.md |
| v0.0.1-rc.3 | 整合文档查询工具 |