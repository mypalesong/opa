---
sidebar_position: 2
---

# API 통합

OPA는 REST API 서버로 실행하여 다양한 애플리케이션과 통합할 수 있습니다.

## OPA 서버 실행

### 기본 실행

```bash
# 정책 파일과 함께 서버 시작
opa run --server ./policies/

# 포트 지정
opa run --server --addr :8181 ./policies/

# 데이터 파일 포함
opa run --server ./policies/ ./data.json
```

### Docker로 실행

```bash
docker run -p 8181:8181 \
  -v $(pwd)/policies:/policies \
  openpolicyagent/opa:latest \
  run --server /policies/
```

### Kubernetes 배포

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: opa
spec:
  replicas: 3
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
          image: openpolicyagent/opa:latest
          args:
            - "run"
            - "--server"
            - "--addr=0.0.0.0:8181"
            - "/policies"
          ports:
            - containerPort: 8181
          volumeMounts:
            - name: policies
              mountPath: /policies
          livenessProbe:
            httpGet:
              path: /health
              port: 8181
          readinessProbe:
            httpGet:
              path: /health
              port: 8181
      volumes:
        - name: policies
          configMap:
            name: opa-policies
---
apiVersion: v1
kind: Service
metadata:
  name: opa
spec:
  selector:
    app: opa
  ports:
    - port: 8181
      targetPort: 8181
```

## REST API

### 정책 쿼리

`POST /v1/data/{path}`

정책을 평가하고 결과를 반환합니다.

```bash
# 정책 평가
curl -X POST http://localhost:8181/v1/data/authz/allow \
  -H "Content-Type: application/json" \
  -d '{
    "input": {
      "user": "alice",
      "action": "read",
      "resource": "/documents/123"
    }
  }'
```

응답:
```json
{
  "result": true
}
```

### 정책 관리

`PUT /v1/policies/{id}`

정책을 업로드합니다.

```bash
curl -X PUT http://localhost:8181/v1/policies/authz \
  -H "Content-Type: text/plain" \
  -d '
    package authz

    default allow := false

    allow if {
      input.user == "admin"
    }
  '
```

`GET /v1/policies/{id}`

정책을 조회합니다.

```bash
curl http://localhost:8181/v1/policies/authz
```

`DELETE /v1/policies/{id}`

정책을 삭제합니다.

```bash
curl -X DELETE http://localhost:8181/v1/policies/authz
```

### 데이터 관리

`PUT /v1/data/{path}`

데이터를 업로드합니다.

```bash
curl -X PUT http://localhost:8181/v1/data/users \
  -H "Content-Type: application/json" \
  -d '{
    "alice": {"role": "admin"},
    "bob": {"role": "user"}
  }'
```

`GET /v1/data/{path}`

데이터를 조회합니다.

```bash
curl http://localhost:8181/v1/data/users
```

`PATCH /v1/data/{path}`

데이터를 부분 수정합니다.

```bash
curl -X PATCH http://localhost:8181/v1/data/users \
  -H "Content-Type: application/json-patch+json" \
  -d '[
    {"op": "add", "path": "/carol", "value": {"role": "editor"}}
  ]'
```

### 헬스 체크

```bash
# 기본 헬스 체크
curl http://localhost:8181/health

# 상세 헬스 체크
curl http://localhost:8181/health?bundles=true&plugins=true
```

## 언어별 통합 예제

### Python

```python
import requests
from typing import Any

class OPAClient:
    def __init__(self, url: str = "http://localhost:8181"):
        self.url = url

    def query(self, path: str, input_data: dict) -> Any:
        """정책을 쿼리합니다."""
        response = requests.post(
            f"{self.url}/v1/data/{path}",
            json={"input": input_data}
        )
        response.raise_for_status()
        return response.json().get("result")

    def check_permission(self, user: str, action: str, resource: str) -> bool:
        """권한을 확인합니다."""
        return self.query("authz/allow", {
            "user": user,
            "action": action,
            "resource": resource
        })

# 사용 예시
opa = OPAClient()

if opa.check_permission("alice", "read", "/documents/123"):
    print("Access granted")
else:
    print("Access denied")
```

### Flask 미들웨어

```python
from functools import wraps
from flask import Flask, request, jsonify, g
import requests

app = Flask(__name__)
OPA_URL = "http://localhost:8181"

def authorize(action: str):
    """OPA 인가 데코레이터"""
    def decorator(f):
        @wraps(f)
        def decorated_function(*args, **kwargs):
            user = request.headers.get("X-User", "anonymous")
            resource = request.path

            response = requests.post(
                f"{OPA_URL}/v1/data/authz/allow",
                json={
                    "input": {
                        "user": user,
                        "action": action,
                        "resource": resource,
                        "method": request.method
                    }
                }
            )

            if not response.json().get("result", False):
                return jsonify({"error": "Access denied"}), 403

            return f(*args, **kwargs)
        return decorated_function
    return decorator

@app.route("/documents/<doc_id>")
@authorize("read")
def get_document(doc_id):
    return jsonify({"id": doc_id, "content": "..."})

@app.route("/documents/<doc_id>", methods=["PUT"])
@authorize("write")
def update_document(doc_id):
    return jsonify({"id": doc_id, "updated": True})
```

### Node.js

```javascript
const axios = require('axios');

class OPAClient {
  constructor(url = 'http://localhost:8181') {
    this.url = url;
  }

  async query(path, input) {
    const response = await axios.post(
      `${this.url}/v1/data/${path}`,
      { input }
    );
    return response.data.result;
  }

  async checkPermission(user, action, resource) {
    return this.query('authz/allow', { user, action, resource });
  }
}

// Express 미들웨어
const opaMiddleware = (action) => {
  return async (req, res, next) => {
    const opa = new OPAClient();
    const user = req.headers['x-user'] || 'anonymous';

    const allowed = await opa.checkPermission(
      user,
      action,
      req.path
    );

    if (!allowed) {
      return res.status(403).json({ error: 'Access denied' });
    }

    next();
  };
};

// 사용 예시
const express = require('express');
const app = express();

app.get('/documents/:id', opaMiddleware('read'), (req, res) => {
  res.json({ id: req.params.id, content: '...' });
});

app.put('/documents/:id', opaMiddleware('write'), (req, res) => {
  res.json({ id: req.params.id, updated: true });
});
```

### Go

```go
package main

import (
    "bytes"
    "encoding/json"
    "fmt"
    "net/http"
)

type OPAClient struct {
    URL string
}

type OPARequest struct {
    Input interface{} `json:"input"`
}

type OPAResponse struct {
    Result bool `json:"result"`
}

func NewOPAClient(url string) *OPAClient {
    return &OPAClient{URL: url}
}

func (c *OPAClient) Query(path string, input interface{}) (bool, error) {
    reqBody := OPARequest{Input: input}
    jsonBody, err := json.Marshal(reqBody)
    if err != nil {
        return false, err
    }

    resp, err := http.Post(
        fmt.Sprintf("%s/v1/data/%s", c.URL, path),
        "application/json",
        bytes.NewBuffer(jsonBody),
    )
    if err != nil {
        return false, err
    }
    defer resp.Body.Close()

    var opaResp OPAResponse
    if err := json.NewDecoder(resp.Body).Decode(&opaResp); err != nil {
        return false, err
    }

    return opaResp.Result, nil
}

// 미들웨어
func OPAMiddleware(action string, next http.Handler) http.Handler {
    opa := NewOPAClient("http://localhost:8181")

    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        user := r.Header.Get("X-User")
        if user == "" {
            user = "anonymous"
        }

        allowed, err := opa.Query("authz/allow", map[string]interface{}{
            "user":     user,
            "action":   action,
            "resource": r.URL.Path,
            "method":   r.Method,
        })

        if err != nil || !allowed {
            http.Error(w, "Access denied", http.StatusForbidden)
            return
        }

        next.ServeHTTP(w, r)
    })
}
```

### Java (Spring Boot)

```java
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;
import org.springframework.http.*;
import java.util.Map;
import java.util.HashMap;

@Component
public class OPAClient {
    private final String opaUrl;
    private final RestTemplate restTemplate;

    public OPAClient() {
        this.opaUrl = "http://localhost:8181";
        this.restTemplate = new RestTemplate();
    }

    public boolean query(String path, Map<String, Object> input) {
        String url = opaUrl + "/v1/data/" + path;

        Map<String, Object> request = new HashMap<>();
        request.put("input", input);

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);

        HttpEntity<Map<String, Object>> entity = new HttpEntity<>(request, headers);

        ResponseEntity<Map> response = restTemplate.postForEntity(url, entity, Map.class);

        Object result = response.getBody().get("result");
        return Boolean.TRUE.equals(result);
    }

    public boolean checkPermission(String user, String action, String resource) {
        Map<String, Object> input = new HashMap<>();
        input.put("user", user);
        input.put("action", action);
        input.put("resource", resource);

        return query("authz/allow", input);
    }
}
```

## Bundle 배포

정책과 데이터를 번들로 패키징하여 배포할 수 있습니다.

### Bundle 생성

```bash
# 디렉토리 구조
bundles/
├── policies/
│   └── authz.rego
├── data/
│   └── roles.json
└── .manifest

# Bundle 빌드
opa build -b ./bundles -o bundle.tar.gz
```

### Bundle 서버에서 로드

```bash
# OPA가 번들을 주기적으로 다운로드
opa run --server \
  --set bundles.authz.resource=http://bundle-server/bundle.tar.gz \
  --set bundles.authz.polling.min_delay_seconds=60
```

### Bundle 설정 (config.yaml)

```yaml
services:
  bundle-server:
    url: http://bundle-server

bundles:
  authz:
    service: bundle-server
    resource: /bundles/authz.tar.gz
    polling:
      min_delay_seconds: 60
      max_delay_seconds: 120

decision_logs:
  console: true
```

## 모니터링

### Decision Logs

```yaml
# config.yaml
decision_logs:
  console: true
  reporting:
    min_delay_seconds: 300
    max_delay_seconds: 600
```

### Prometheus 메트릭

```bash
# 메트릭 엔드포인트 활성화
opa run --server --set status.prometheus=true
```

```bash
# 메트릭 조회
curl http://localhost:8181/metrics
```

## 다음 단계

- [Envoy 통합](./envoy) - 서비스 메시에서 OPA 사용
- [RBAC 예제](../examples/rbac) - 역할 기반 접근 제어 구현
