# 用 Spring Boot 重构 GinAdmin 后端:学习 + 重构计划

> 目标:边学 Spring Boot,边把 `apps/server`(Go + Gin)重写为 `apps/server-java`(Spring Boot)。
> 前端 `apps/web` 不动,**保持接口路径和返回格式完全一致**,前端无需改代码即可切换。
> 原 Go 后端保留,对照验证,全部通过后再下线。

---

## 0. 技术选型

| 当前(Go) | Spring 对应 | 说明 |
|---|---|---|
| Gin | Spring Boot 3 + Spring MVC | Web 框架 |
| GORM | Spring Data JPA(Hibernate) | ORM。想更像手写 SQL 可换 MyBatis-Plus |
| MySQL | MySQL 8 | 表结构直接复用 `SQL/createTableDemoSql.sql` |
| viper/yaml 配置 | `application.yml` + `@ConfigurationProperties` | |
| Gin 中间件 | `Filter` / `HandlerInterceptor` | |
| validator/v10 | Jakarta Validation(`@Valid`、`@NotBlank`) | |
| golang-jwt | jjwt | |
| Casbin | jcasbin | 复用 `rbac_model.conf` |
| zap + 切割 | SLF4J + Logback | 内置滚动 |
| cobra | `main` + Spring Profile | |
| 自定义 `Resp()` | `Result<T>` + `@RestControllerAdvice` | 统一返回/异常 |
| Dockerfile | 多阶段 Maven 构建 | |

版本:**JDK 21(LTS) + Spring Boot 3.3+ + Maven**。IDE:IntelliJ IDEA(Community 即可)。

---

## 1. 学习路线(先学 1~2 周,再边写边学)

1. **Java 基础**(Go 转 Java 重点看差异)
   - 类/接口/泛型/集合(`List/Map`)、`Optional`、`Stream`、`record`、异常体系
   - 注解(annotation)——Spring 的核心用法
   - 对比:Go 的 struct+interface ≈ Java 的 class+interface;Go 显式 `err` ≈ Java 异常
2. **Spring 核心思想**
   - IoC / DI:对象不自己 `new`,由容器注入(对应 Go 里 `NewXxxController()` 手动组装)
   - 常用注解:`@Component @Service @Repository @Configuration @Bean @Autowired`(推荐构造器注入)
3. **Spring MVC**:`@RestController @RequestMapping @GetMapping @PostMapping @RequestBody @RequestParam @PathVariable`
4. **数据层**:JPA 实体、Repository、事务 `@Transactional`、分页
5. **横切能力**:拦截器/过滤器、全局异常、参数校验、日志
6. **安全**:JWT + 权限(先自写 Interceptor,再可选升级 Spring Security)
7. **测试与部署**:JUnit5、MockMvc、Docker

推荐资料:官方 [spring.io/guides](https://spring.io/guides)、Spring Boot Reference、B 站「黑马 Spring Boot 3」、书《Spring 实战》。

---

## 2. 重构总体策略

- 新建 `apps/server-java`,与 `apps/server` 并行。
- **自底向上、按模块垂直切片**:每完成一个模块(Controller→Service→Repository),用前端/Postman 对照验证。
- 顺序由简到难:`ping → 登录/JWT → 当前用户 → 角色/菜单/部门 → 权限(Casbin) → 上传 → 仪表盘`。
- 前端通过 Vite 代理或环境变量切到 Java 端口(如 8081)验证。

---

## 3. 分步计划

### 阶段 0:环境(0.5 天)
1. 安装 JDK 21、Maven、IntelliJ IDEA,`java -version` 验证。
2. 本地 MySQL 沿用现有库 `GinAdminMysql`。

### 阶段 1:骨架(0.5 天)
1. 访问 [start.spring.io](https://start.spring.io) 生成项目:
   - Maven / Java 21 / Group `com.ginadmin` / Artifact `server-java`
   - 依赖:`Spring Web`、`Spring Data JPA`、`MySQL Driver`、`Validation`、`Lombok`
2. 解压到 `apps/server-java`。
3. 目录结构(对应 Go 的 `internal/*`):

```
com.ginadmin
├── controller      # 对应 internal/controller
├── service         # 对应 internal/service
├── repository      # 对应 GORM 查询
├── entity          # 对应 internal/model
├── dto             # 对应 validator/form(请求/响应对象)
├── common          # Result、ErrorCode、BizException
├── config          # 配置类、CORS、拦截器注册
├── interceptor     # 对应 middleware
└── util            # JwtUtil 等
```

4. `application.yml`(对应 `config.yaml`):

```yaml
server:
  port: 8081
spring:
  datasource:
    url: jdbc:mysql://127.0.0.1:3306/GinAdminMysql?useSSL=false&serverTimezone=Asia/Shanghai&characterEncoding=utf8
    username: root
    password: 123456
  jpa:
    hibernate.ddl-auto: none      # 表已存在,不让 Hibernate 改表
    open-in-view: false
  jackson:
    time-zone: Asia/Shanghai
app:
  jwt:
    secret-key: "your-256-bit-secret-key-please-change-to-longer-one"
    ttl: 2h
    refresh-ttl: 168h
  upload:
    base-path: uploadFiles
```

5. 写第一个接口 `GET /ping`:

```java
@RestController
public class PingController {
    @GetMapping("/ping")
    public String ping() { return "pong"; }
}
```
运行 `mvn spring-boot:run`,访问 `localhost:8081/ping`。

### 阶段 2:统一返回与异常(0.5 天)
对应 Go 的 `pkg/response`、`pkg/errors`。

```java
public record Result<T>(int code, String msg, T data, String cost, String requestId) {
    public static <T> Result<T> ok(T data) { return new Result<>(0, "", data, "", MDC.get("requestId")); }
    public static Result<Void> fail(int code, String msg) { return new Result<>(code, msg, null, "", MDC.get("requestId")); }
}

public class BizException extends RuntimeException {
    private final int code;
    public BizException(int code, String msg) { super(msg); this.code = code; }
    public int getCode() { return code; }
}

@RestControllerAdvice
public class GlobalExceptionHandler {
    @ExceptionHandler(BizException.class)
    public Result<Void> biz(BizException e) { return Result.fail(e.getCode(), e.getMessage()); }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public Result<Void> valid(MethodArgumentNotValidException e) {
        return Result.fail(400, e.getBindingResult().getFieldError().getDefaultMessage());
    }

    @ExceptionHandler(Exception.class)
    public Result<Void> other(Exception e) { return Result.fail(500, "服务器错误"); }
}
```
**注意**:`code`/`msg` 的取值要与 `internal/pkg/errors/code.go` 一致,前端才不用改。

### 阶段 3:实体 + Repository(1 天)
对应 `internal/model`。以 `admin_user` 为例:

```java
@Entity @Table(name = "admin_user")
@Getter @Setter
@SQLRestriction("deleted_at = 0")           // 对应 GORM soft_delete,按你表实际字段调整
public class AdminUser {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String username;
    private String password;
    private Integer status;
    // 其余字段对照 SQL 文件
}

public interface AdminUserRepository extends JpaRepository<AdminUser, Long> {
    Optional<AdminUser> findByUsername(String username);
}
```
依次建立:`Role / Menu / Department / Api / 各 *_map / UploadTask`。多对多关系先用 map 表实体手动维护(和 Go 版一致,最易对照)。

### 阶段 4:登录 + JWT(1 天)
对应 `controller/login.go`、`service/auth.go`、`utils/jwt.go`、`middleware/parse_token.go`。

1. 加依赖 `io.jsonwebtoken:jjwt-api / jjwt-impl / jjwt-jackson`,密码用 `spring-security-crypto` 的 `BCryptPasswordEncoder`(先确认 Go 版密码哈希算法,保持一致)。
2. `JwtUtil`:`generate(userId, ttl)`、`parse(token)`。
3. `LoginController`:

```java
@RestController @RequestMapping("/api/v1")
@RequiredArgsConstructor
public class LoginController {
    private final AuthService authService;

    @PostMapping("/login")
    public Result<LoginVO> login(@Valid @RequestBody LoginDTO dto) {
        return Result.ok(authService.login(dto));
    }
}
```
4. `ParseTokenInterceptor`(`HandlerInterceptor`):解析 `Authorization`,把用户 ID 放入 `request.setAttribute`,等价于 Go 的 `c.Set`。
5. 在 `WebMvcConfigurer.addInterceptors` 注册,排除 `/login`、`/ping`。
6. 实现 `auth/refresh-token`、`auth/check-token`。

### 阶段 5:权限注解(0.5 天)
Go 里用 `AuthNone / AuthLogin / AuthPerm` 标记路由。Java 用自定义注解更自然:

```java
@Target(METHOD) @Retention(RUNTIME)
public @interface Auth { AuthMode value() default AuthMode.LOGIN; }
```
拦截器里读取 `HandlerMethod` 上的 `@Auth`:`NONE` 放行、`LOGIN` 校验 token、`PERM` 额外走 Casbin。

### 阶段 6:业务模块(每个 0.5~1 天)
按此顺序,每个都做 Controller + Service + DTO + Repository,并与 Go 版接口对照:
1. `admin-user`:get / update-profile / list / detail / create / update / delete / bind-role / changeAccountStatus
2. `role`:list / detail / create / update / delete
3. `menu`、`dept`
4. `dashboard/overview`
5. 参数校验:把 `validator/form/*` 翻成 DTO + 注解

```java
public record RoleCreateDTO(
    @NotBlank(message = "角色名不能为空") String name,
    String remark) {}
```
分页:`PageRequest.of(page-1, size)`,返回结构按现有前端格式封装。
事务:涉及多表(如绑定角色)的 Service 方法加 `@Transactional`。

### 阶段 7:Casbin 权限(1 天)
1. 依赖 `org.casbin:jcasbin` + `jdbc-adapter`(或自行实现从 DB 加载策略)。
2. 复用根目录 `rbac_model.conf`,放到 `resources/`。
3. 对应 `access/casbin/enforcer.go`、`service/casbin_sync.go`:角色/菜单/API 变更后同步策略。
4. `PERM` 模式下调用 `enforcer.enforce(userId/roleId, path, method)`。

### 阶段 8:跨域、请求元信息、日志(0.5 天)
- CORS:`WebMvcConfigurer.addCorsMappings`(对应 `cors.go`)
- RequestId / 耗时:`OncePerRequestFilter` 里生成 UUID 放 `MDC`,计算 cost(对应 `request_meta.go`、`logger.go`)
- 日志:`logback-spring.xml` 配置按天滚动 + 保留 15 天
- Recovery:已由 `GlobalExceptionHandler` 覆盖

### 阶段 9:文件分片上传(1 天)
对应 `controller/upload.go`、`service/upload.go`:
- `init / status / chunk / complete / abort`
- 接收文件用 `MultipartFile`;合并用 `Files` / `RandomAccessFile`
- 调大限制:`spring.servlet.multipart.max-file-size`、`max-request-size`

### 阶段 10:测试与对照验证(1 天)
1. 每个 Service 写 JUnit5 + Mockito 单测;Controller 用 `MockMvc`。
2. 用同一份 Postman/前端分别请求 Go(8080)与 Java(8081),**对比返回 JSON**。
3. 前端切换后端地址,走完所有页面。

### 阶段 11:部署(0.5 天)
- `Dockerfile` 多阶段:`maven:3.9-eclipse-temurin-21` 构建 → `eclipse-temurin:21-jre` 运行
- 更新 `docker-compose.yml`、`Makefile`(`dev-backend` 指向 `mvn spring-boot:run`)、`pnpm` 脚本
- 验证完毕后删除 `apps/server`(或归档)

---

## 4. Go → Java 常见差异速查

| Go | Java/Spring |
|---|---|
| `c.ShouldBindJSON(&form)` | `@Valid @RequestBody Dto dto` |
| `c.Query("id")` | `@RequestParam Long id` |
| `c.Set/Get` | `request.setAttribute/getAttribute` |
| `if err != nil` | `try/catch` 或抛 `BizException` |
| `NewXxx()` 手工组装 | 构造器注入 + `@RequiredArgsConstructor` |
| `db.Where().First()` | `repository.findByXxx()` / `@Query` |
| `context` 传值 | `ThreadLocal` / `MDC` / `RequestContextHolder` |
| goroutine | `@Async` / 线程池 / 虚拟线程(JDK21) |

---

## 5. 预估与建议

- 总工期:学习 1~2 周 + 重构约 2~3 周(业余时间)。
- 里程碑:M1 阶段1-2 跑通;M2 阶段3-5 登录可用;M3 阶段6-7 前端主功能可用;M4 全部完成并部署。
- 建议先做到 **M2**(能登录),再决定是否继续,风险最小。
- 进阶(可选):Spring Security 替换自写拦截器、MapStruct 做 DTO 转换、Redis 缓存、Flyway 管理表结构、Swagger(springdoc)生成接口文档。

---

## 6. 下一步

确认计划后,我可以按阶段逐步带你做:每次只做一个阶段,先讲原理、再给代码位置和写法。
你可以先告诉我:ORM 选 **JPA** 还是 **MyBatis-Plus**,以及是否接受 `apps/server-java` 的目录命名。
