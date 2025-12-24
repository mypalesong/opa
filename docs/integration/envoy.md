---
sidebar_position: 3
---

# Envoy 통합

OPA는 Envoy 프록시와 통합하여 서비스 메시에서 세밀한 접근 제어를 구현할 수 있습니다.

## 개요

```text
┌─────────────────────────────────────────────────────────────────┐
│                        Service Mesh                            │
│                                                                 │
│  ┌─────────────┐     ┌─────────────┐     ┌─────────────┐       │
│  │   Client    │────▶│    Envoy    │────▶│   Service   │       │
│  │             │     │   Proxy     │     │             │       │
│  └─────────────┘     └──────┬──────┘     └─────────────┘       │
│                             │                                   │
│                             │ External Authorization            │
│                             ▼                                   │
│                      ┌─────────────┐                           │
│                      │  OPA/Envoy  │                           │
│                      │   Plugin    │                           │
│                      └─────────────┘                           │
└─────────────────────────────────────────────────────────────────┘
```

## OPA-Envoy 플러그인

OPA-Envoy 플러그인은 OPA에 Envoy External Authorization gRPC 서버를 추가합니다.

### 설치

```bash
# Docker 이미지 사용
docker pull openpolicyagent/opa:latest-envoy
```

### 실행

```bash
docker run -p 9191:9191 -p 8181:8181 \
  -v $(pwd)/policy.rego:/policy.rego \
  openpolicyagent/opa:latest-envoy \
  run --server \
  --addr=0.0.0.0:8181 \
  --set=plugins.envoy_ext_authz_grpc.addr=:9191 \
  --set=plugins.envoy_ext_authz_grpc.path=envoy/authz/allow \
  /policy.rego
```

## Envoy 설정

### External Authorization Filter

```yaml
# envoy.yaml
static_resources:
  listeners:
    - name: listener_0
      address:
        socket_address:
          address: 0.0.0.0
          port_value: 8080
      filter_chains:
        - filters:
            - name: envoy.filters.network.http_connection_manager
              typed_config:
                "@type": type.googleapis.com/envoy.extensions.filters.network.http_connection_manager.v3.HttpConnectionManager
                stat_prefix: ingress_http
                http_filters:
                  # External Authorization Filter
                  - name: envoy.filters.http.ext_authz
                    typed_config:
                      "@type": type.googleapis.com/envoy.extensions.filters.http.ext_authz.v3.ExtAuthz
                      transport_api_version: V3
                      grpc_service:
                        envoy_grpc:
                          cluster_name: opa
                        timeout: 0.5s
                      failure_mode_allow: false
                      with_request_body:
                        max_request_bytes: 8192
                        allow_partial_message: true
                  - name: envoy.filters.http.router
                    typed_config:
                      "@type": type.googleapis.com/envoy.extensions.filters.http.router.v3.Router
                route_config:
                  name: local_route
                  virtual_hosts:
                    - name: backend
                      domains: ["*"]
                      routes:
                        - match:
                            prefix: "/"
                          route:
                            cluster: backend

  clusters:
    - name: opa
      type: STRICT_DNS
      lb_policy: ROUND_ROBIN
      typed_extension_protocol_options:
        envoy.extensions.upstreams.http.v3.HttpProtocolOptions:
          "@type": type.googleapis.com/envoy.extensions.upstreams.http.v3.HttpProtocolOptions
          explicit_http_config:
            http2_protocol_options: {}
      load_assignment:
        cluster_name: opa
        endpoints:
          - lb_endpoints:
              - endpoint:
                  address:
                    socket_address:
                      address: opa
                      port_value: 9191

    - name: backend
      type: STRICT_DNS
      lb_policy: ROUND_ROBIN
      load_assignment:
        cluster_name: backend
        endpoints:
          - lb_endpoints:
              - endpoint:
                  address:
                    socket_address:
                      address: backend
                      port_value: 8080
```

## 정책 작성

### 기본 인가 정책

```rego
package envoy.authz

import input.attributes.request.http as http_request

default allow := false

# 관리자는 모든 접근 허용
allow if {
    is_admin
}

# 인증된 사용자는 GET 요청 허용
allow if {
    is_authenticated
    http_request.method == "GET"
}

# 사용자 자신의 리소스에 대한 접근 허용
allow if {
    is_authenticated
    is_own_resource
}

# 헬퍼 규칙
is_admin if {
    token.payload.role == "admin"
}

is_authenticated if {
    token.valid
}

is_own_resource if {
    user_id := token.payload.sub
    resource_owner := extract_owner(http_request.path)
    user_id == resource_owner
}

# JWT 토큰 파싱
token := {"valid": valid, "payload": payload} if {
    auth_header := http_request.headers.authorization
    startswith(auth_header, "Bearer ")
    jwt := substring(auth_header, 7, -1)
    [valid, _, payload] := io.jwt.decode_verify(jwt, {
        "secret": "your-secret-key"
    })
}

# 경로에서 사용자 ID 추출
extract_owner(path) := owner if {
    parts := split(path, "/")
    parts[1] == "users"
    owner := parts[2]
}
```

### 상세한 입력 데이터

Envoy에서 OPA로 전송되는 입력 데이터 구조:

```json
{
  "attributes": {
    "request": {
      "http": {
        "method": "GET",
        "path": "/api/users/123",
        "headers": {
          "authorization": "Bearer eyJ...",
          "content-type": "application/json",
          "x-forwarded-for": "192.168.1.100"
        },
        "body": "...",
        "host": "api.example.com",
        "scheme": "https",
        "protocol": "HTTP/1.1"
      }
    },
    "source": {
      "address": {
        "socketAddress": {
          "address": "192.168.1.100",
          "portValue": 54321
        }
      }
    },
    "destination": {
      "address": {
        "socketAddress": {
          "address": "10.0.0.1",
          "portValue": 8080
        }
      }
    },
    "metadataContext": {
      "filterMetadata": {}
    }
  }
}
```

### 경로 기반 접근 제어

```rego
package envoy.authz

import input.attributes.request.http as http_request

default allow := false

# 경로별 권한 정의
path_permissions := {
    "/api/public": {"methods": ["GET"], "roles": ["*"]},
    "/api/users": {"methods": ["GET", "POST"], "roles": ["admin", "user"]},
    "/api/users/*": {"methods": ["GET", "PUT", "DELETE"], "roles": ["admin", "owner"]},
    "/api/admin": {"methods": ["GET", "POST", "PUT", "DELETE"], "roles": ["admin"]}
}

allow if {
    permission := get_permission(http_request.path)
    http_request.method in permission.methods
    has_required_role(permission.roles)
}

get_permission(path) := permission if {
    permission := path_permissions[path]
} else := permission if {
    # 와일드카드 매칭
    some pattern, perm in path_permissions
    glob.match(pattern, ["/"], path)
    permission := perm
}

has_required_role(roles) if {
    "*" in roles
}

has_required_role(roles) if {
    user_role := token.payload.role
    user_role in roles
}

has_required_role(roles) if {
    "owner" in roles
    is_resource_owner
}
```

### 응답 헤더 추가

```rego
package envoy.authz

import input.attributes.request.http as http_request

default allow := false

# 허용 결과와 함께 헤더 반환
response := {
    "allowed": true,
    "headers": {
        "x-user-id": token.payload.sub,
        "x-user-role": token.payload.role
    }
} if {
    allow
}

response := {
    "allowed": false,
    "http_status": 403,
    "body": "Access denied"
} if {
    not allow
}

allow if {
    # 인가 로직
    is_authenticated
    has_permission
}
```

## Istio 통합

Istio 서비스 메시에서 OPA를 사용하는 방법입니다.

### EnvoyFilter 설정

```yaml
apiVersion: networking.istio.io/v1alpha3
kind: EnvoyFilter
metadata:
  name: opa-ext-authz
  namespace: istio-system
spec:
  configPatches:
    - applyTo: HTTP_FILTER
      match:
        context: SIDECAR_INBOUND
        listener:
          filterChain:
            filter:
              name: envoy.filters.network.http_connection_manager
              subFilter:
                name: envoy.filters.http.router
      patch:
        operation: INSERT_BEFORE
        value:
          name: envoy.filters.http.ext_authz
          typed_config:
            "@type": type.googleapis.com/envoy.extensions.filters.http.ext_authz.v3.ExtAuthz
            transport_api_version: V3
            grpc_service:
              envoy_grpc:
                cluster_name: outbound|9191||opa.default.svc.cluster.local
              timeout: 1s
            failure_mode_allow: false
```

### OPA 사이드카 배포

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: opa-policy
data:
  policy.rego: |
    package envoy.authz

    default allow := false

    allow if {
      input.attributes.request.http.method == "GET"
    }
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: opa
spec:
  replicas: 1
  selector:
    matchLabels:
      app: opa
  template:
    metadata:
      labels:
        app: opa
    spec:
      containers:
        - name: opa
          image: openpolicyagent/opa:latest-envoy
          args:
            - "run"
            - "--server"
            - "--addr=0.0.0.0:8181"
            - "--set=plugins.envoy_ext_authz_grpc.addr=:9191"
            - "--set=plugins.envoy_ext_authz_grpc.path=envoy/authz/allow"
            - "/policies/policy.rego"
          ports:
            - containerPort: 8181
            - containerPort: 9191
          volumeMounts:
            - name: policy
              mountPath: /policies
      volumes:
        - name: policy
          configMap:
            name: opa-policy
---
apiVersion: v1
kind: Service
metadata:
  name: opa
spec:
  selector:
    app: opa
  ports:
    - name: http
      port: 8181
      targetPort: 8181
    - name: grpc
      port: 9191
      targetPort: 9191
```

## Rate Limiting 정책

```rego
package envoy.authz

import input.attributes.request.http as http_request

default allow := false

# 사용자별 요청 횟수 추적 (외부 데이터 필요)
allow if {
    is_authenticated
    not rate_limited
}

rate_limited if {
    user_id := token.payload.sub
    request_count := data.rate_limits[user_id].count
    request_count > 100  # 분당 100 요청 제한
}

# 응답에 Rate Limit 헤더 추가
response["headers"]["X-RateLimit-Limit"] := "100"
response["headers"]["X-RateLimit-Remaining"] := remaining if {
    user_id := token.payload.sub
    count := data.rate_limits[user_id].count
    remaining := sprintf("%d", [100 - count])
}
```

## 디버깅

### 결정 로그 활성화

```bash
opa run --server \
  --set=decision_logs.console=true \
  --set=plugins.envoy_ext_authz_grpc.addr=:9191 \
  policy.rego
```

### 정책 테스트

```bash
# 입력 파일 준비
cat > input.json << 'EOF'
{
  "attributes": {
    "request": {
      "http": {
        "method": "GET",
        "path": "/api/users/123",
        "headers": {
          "authorization": "Bearer eyJ..."
        }
      }
    }
  }
}
EOF

# 정책 평가
opa eval -i input.json -d policy.rego "data.envoy.authz.allow"
```

## 다음 단계

- [RBAC 예제](../examples/rbac) - 역할 기반 접근 제어 구현
- [HTTP API 보호](../examples/http-api) - HTTP API 보안 정책
