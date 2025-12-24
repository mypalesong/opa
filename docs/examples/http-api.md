---
sidebar_position: 2
---

# HTTP API 보호

OPA를 사용하여 HTTP API를 보호하는 다양한 패턴을 설명합니다.

## 기본 API 인가

### 정책 (api_authz.rego)

```rego
package api.authz

import input.request

default allow := false

# API 경로와 메서드에 따른 권한 정의
api_permissions := {
    "GET /api/users": ["admin", "user"],
    "POST /api/users": ["admin"],
    "GET /api/users/*": ["admin", "user", "self"],
    "PUT /api/users/*": ["admin", "self"],
    "DELETE /api/users/*": ["admin"],
    "GET /api/products": ["admin", "user", "guest"],
    "POST /api/products": ["admin"],
    "PUT /api/products/*": ["admin"],
    "DELETE /api/products/*": ["admin"],
    "GET /api/orders": ["admin", "user"],
    "POST /api/orders": ["user"],
    "GET /api/orders/*": ["admin", "self"],
}

# 메인 인가 규칙
allow if {
    permission_key := get_permission_key
    allowed_roles := api_permissions[permission_key]
    user_has_role(allowed_roles)
}

# 경로 패턴 매칭
get_permission_key := key if {
    key := concat(" ", [request.method, request.path])
    api_permissions[key]
}

get_permission_key := key if {
    not api_permissions[concat(" ", [request.method, request.path])]
    key := match_wildcard_path
}

match_wildcard_path := key if {
    parts := split(request.path, "/")
    count(parts) > 3
    base_path := concat("/", array.slice(parts, 0, 3))
    key := concat(" ", [request.method, concat("", [base_path, "/*"])])
}

# 역할 확인
user_has_role(roles) if {
    "guest" in roles
}

user_has_role(roles) if {
    request.user.role in roles
}

user_has_role(roles) if {
    "self" in roles
    is_self_access
}

# 자신의 리소스 접근 확인
is_self_access if {
    parts := split(request.path, "/")
    resource_id := parts[3]
    resource_id == request.user.id
}
```

## JWT 기반 인증

### 정책 (jwt_authz.rego)

```rego
package jwt.authz

import input.request

default allow := false

# JWT 검증 및 디코딩
token := {"valid": valid, "payload": payload} if {
    auth_header := request.headers.authorization
    startswith(auth_header, "Bearer ")
    jwt_token := substring(auth_header, 7, -1)
    [valid, _, payload] := io.jwt.decode_verify(jwt_token, {
        "secret": data.jwt_secret,
        "iss": "https://auth.example.com",
        "aud": "api.example.com"
    })
}

# 토큰이 유효하고 만료되지 않았는지 확인
allow if {
    token.valid
    not token_expired
    has_required_scope
}

# 토큰 만료 확인
token_expired if {
    exp := token.payload.exp
    now := time.now_ns() / 1000000000
    now > exp
}

# 필요한 스코프 확인
has_required_scope if {
    required := get_required_scopes
    every scope in required {
        scope in token.payload.scopes
    }
}

# API 엔드포인트별 필요 스코프
required_scopes := {
    "GET /api/users": ["users:read"],
    "POST /api/users": ["users:write"],
    "DELETE /api/users/*": ["users:delete"],
    "GET /api/orders": ["orders:read"],
    "POST /api/orders": ["orders:write"],
}

get_required_scopes := scopes if {
    key := concat(" ", [request.method, request.path])
    scopes := required_scopes[key]
}

get_required_scopes := scopes if {
    key := get_wildcard_key(request.method, request.path)
    scopes := required_scopes[key]
}

get_wildcard_key(method, path) := key if {
    parts := split(path, "/")
    count(parts) > 3
    base := concat("/", array.slice(parts, 0, 3))
    key := concat(" ", [method, concat("", [base, "/*"])])
}

# 응답에 사용자 정보 추가
response := {
    "allowed": true,
    "user": {
        "id": token.payload.sub,
        "email": token.payload.email,
        "roles": token.payload.roles
    }
} if {
    allow
}

response := {
    "allowed": false,
    "error": error_message
} if {
    not allow
}

error_message := "Invalid or missing token" if {
    not token.valid
}

error_message := "Token expired" if {
    token.valid
    token_expired
}

error_message := "Insufficient permissions" if {
    token.valid
    not token_expired
    not has_required_scope
}
```

## Rate Limiting

### 정책 (rate_limit.rego)

```rego
package api.rate_limit

import input.request

# Rate limit 설정
rate_limits := {
    "guest": {"requests_per_minute": 10, "requests_per_hour": 100},
    "user": {"requests_per_minute": 60, "requests_per_hour": 1000},
    "admin": {"requests_per_minute": 120, "requests_per_hour": 5000},
    "premium": {"requests_per_minute": 300, "requests_per_hour": 10000}
}

default allow := true

# Rate limit 초과 확인
allow := false if {
    limit := get_rate_limit
    current := get_current_usage
    current.requests_per_minute >= limit.requests_per_minute
}

allow := false if {
    limit := get_rate_limit
    current := get_current_usage
    current.requests_per_hour >= limit.requests_per_hour
}

get_rate_limit := limit if {
    user_tier := request.user.tier
    limit := rate_limits[user_tier]
}

get_rate_limit := limit if {
    not request.user.tier
    limit := rate_limits["guest"]
}

# 외부 데이터에서 현재 사용량 가져오기
get_current_usage := usage if {
    usage := data.rate_limit_usage[request.user.id]
}

get_current_usage := {"requests_per_minute": 0, "requests_per_hour": 0} if {
    not data.rate_limit_usage[request.user.id]
}

# 응답 헤더
response_headers := {
    "X-RateLimit-Limit-Minute": sprintf("%d", [limit.requests_per_minute]),
    "X-RateLimit-Remaining-Minute": sprintf("%d", [remaining_minute]),
    "X-RateLimit-Limit-Hour": sprintf("%d", [limit.requests_per_hour]),
    "X-RateLimit-Remaining-Hour": sprintf("%d", [remaining_hour])
} if {
    limit := get_rate_limit
    current := get_current_usage
    remaining_minute := limit.requests_per_minute - current.requests_per_minute
    remaining_hour := limit.requests_per_hour - current.requests_per_hour
}
```

## IP 기반 접근 제어

### 정책 (ip_acl.rego)

```rego
package api.ip_acl

import input.request

default allow := false

# IP 화이트리스트/블랙리스트
ip_whitelist := ["10.0.0.0/8", "192.168.0.0/16", "172.16.0.0/12"]
ip_blacklist := ["203.0.113.0/24"]  # 악성 IP 대역

# 국가별 제한 (예시)
blocked_countries := ["XX", "YY"]

allow if {
    not is_blacklisted
    is_whitelisted
}

allow if {
    not is_blacklisted
    not requires_whitelist
    not is_blocked_country
}

is_blacklisted if {
    some cidr in ip_blacklist
    net.cidr_contains(cidr, request.client_ip)
}

is_whitelisted if {
    some cidr in ip_whitelist
    net.cidr_contains(cidr, request.client_ip)
}

requires_whitelist if {
    request.path == "/api/admin"
}

requires_whitelist if {
    startswith(request.path, "/api/internal/")
}

is_blocked_country if {
    country := geo_lookup(request.client_ip)
    country in blocked_countries
}

# 가상의 GeoIP 조회 (실제로는 외부 데이터 사용)
geo_lookup(ip) := country if {
    country := data.geo_data[ip]
}
```

## 요청 본문 검증

### 정책 (request_validation.rego)

```rego
package api.validation

import input.request

default valid := false

# 요청이 유효한지 확인
valid if {
    count(errors) == 0
}

# 모든 오류 수집
errors contains error if {
    request.method in ["POST", "PUT", "PATCH"]
    not request.body
    error := {"field": "body", "message": "Request body is required"}
}

errors contains error if {
    request.method == "POST"
    request.path == "/api/users"
    not request.body.email
    error := {"field": "email", "message": "Email is required"}
}

errors contains error if {
    request.method == "POST"
    request.path == "/api/users"
    request.body.email
    not valid_email(request.body.email)
    error := {"field": "email", "message": "Invalid email format"}
}

errors contains error if {
    request.method == "POST"
    request.path == "/api/users"
    not request.body.password
    error := {"field": "password", "message": "Password is required"}
}

errors contains error if {
    request.method == "POST"
    request.path == "/api/users"
    request.body.password
    count(request.body.password) < 8
    error := {"field": "password", "message": "Password must be at least 8 characters"}
}

errors contains error if {
    request.method == "POST"
    request.path == "/api/orders"
    not request.body.items
    error := {"field": "items", "message": "Order items are required"}
}

errors contains error if {
    request.method == "POST"
    request.path == "/api/orders"
    request.body.items
    count(request.body.items) == 0
    error := {"field": "items", "message": "Order must have at least one item"}
}

errors contains error if {
    request.method == "POST"
    request.path == "/api/orders"
    some item in request.body.items
    item.quantity <= 0
    error := {"field": "items.quantity", "message": "Item quantity must be positive"}
}

# 이메일 유효성 검사
valid_email(email) if {
    regex.match(`^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$`, email)
}

# SQL Injection 방지
errors contains error if {
    some key, value in request.body
    is_string(value)
    contains_sql_injection(value)
    error := {"field": key, "message": "Potentially malicious input detected"}
}

contains_sql_injection(value) if {
    patterns := [
        `(?i)(SELECT|INSERT|UPDATE|DELETE|DROP|UNION|ALTER)`,
        `(?i)(--|;|/\*|\*/)`,
        `(?i)(\bOR\b|\bAND\b).*=`
    ]
    some pattern in patterns
    regex.match(pattern, value)
}

# XSS 방지
errors contains error if {
    some key, value in request.body
    is_string(value)
    contains_xss(value)
    error := {"field": key, "message": "Potentially malicious HTML detected"}
}

contains_xss(value) if {
    patterns := [
        `<script[^>]*>`,
        `javascript:`,
        `on\w+\s*=`
    ]
    some pattern in patterns
    regex.match(pattern, lower(value))
}
```

## 통합 미들웨어

### Express.js 통합

```javascript
const axios = require('axios');
const express = require('express');

const app = express();
app.use(express.json());

const OPA_URL = 'http://localhost:8181';

// OPA 정책 평가 함수
async function evaluatePolicy(path, input) {
  const response = await axios.post(
    `${OPA_URL}/v1/data/${path}`,
    { input }
  );
  return response.data;
}

// 인증 미들웨어
async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).json({ error: 'Authorization required' });
  }

  try {
    const result = await evaluatePolicy('jwt/authz/response', {
      request: {
        headers: { authorization: authHeader },
        method: req.method,
        path: req.path
      }
    });

    if (!result.result.allowed) {
      return res.status(401).json({ error: result.result.error });
    }

    req.user = result.result.user;
    next();
  } catch (error) {
    res.status(500).json({ error: 'Authentication failed' });
  }
}

// 인가 미들웨어
async function authorize(req, res, next) {
  try {
    const result = await evaluatePolicy('api/authz/allow', {
      request: {
        method: req.method,
        path: req.path,
        user: req.user
      }
    });

    if (!result.result) {
      return res.status(403).json({ error: 'Access denied' });
    }

    next();
  } catch (error) {
    res.status(500).json({ error: 'Authorization failed' });
  }
}

// Rate Limiting 미들웨어
async function rateLimit(req, res, next) {
  try {
    const result = await evaluatePolicy('api/rate_limit', {
      request: {
        user: req.user || { id: req.ip, tier: 'guest' }
      }
    });

    // Rate limit 헤더 추가
    if (result.result.response_headers) {
      Object.entries(result.result.response_headers).forEach(([key, value]) => {
        res.set(key, value);
      });
    }

    if (!result.result.allow) {
      return res.status(429).json({ error: 'Rate limit exceeded' });
    }

    next();
  } catch (error) {
    next(); // Rate limit 실패 시 통과
  }
}

// 요청 검증 미들웨어
async function validateRequest(req, res, next) {
  try {
    const result = await evaluatePolicy('api/validation', {
      request: {
        method: req.method,
        path: req.path,
        body: req.body
      }
    });

    if (!result.result.valid) {
      return res.status(400).json({
        error: 'Validation failed',
        errors: result.result.errors
      });
    }

    next();
  } catch (error) {
    res.status(500).json({ error: 'Validation failed' });
  }
}

// 미들웨어 적용
app.use(rateLimit);
app.use('/api', authenticate);
app.use('/api', authorize);
app.use('/api', validateRequest);

// 라우트 정의
app.get('/api/users', (req, res) => {
  res.json({ users: [...] });
});

app.post('/api/users', (req, res) => {
  res.json({ created: true });
});

app.listen(3000);
```

## 다음 단계

- [데이터 필터링](./data-filtering) - 데이터 필터링 예제
