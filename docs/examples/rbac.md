---
sidebar_position: 1
---

# RBAC 예제

역할 기반 접근 제어(Role-Based Access Control)를 OPA로 구현하는 방법을 설명합니다.

## 기본 RBAC 모델

```text
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│    Users     │────▶│    Roles     │────▶│ Permissions  │
│              │     │              │     │              │
│  - alice     │     │  - admin     │     │  - read      │
│  - bob       │     │  - editor    │     │  - write     │
│  - carol     │     │  - viewer    │     │  - delete    │
└──────────────┘     └──────────────┘     └──────────────┘
```

## 데이터 모델

### 역할-권한 매핑 (data.json)

```json
{
  "role_permissions": {
    "admin": ["read", "write", "delete", "manage_users"],
    "editor": ["read", "write"],
    "viewer": ["read"]
  },
  "user_roles": {
    "alice": ["admin"],
    "bob": ["editor"],
    "carol": ["viewer"],
    "dave": ["editor", "viewer"]
  },
  "resource_permissions": {
    "documents": {
      "read": ["viewer", "editor", "admin"],
      "write": ["editor", "admin"],
      "delete": ["admin"]
    },
    "users": {
      "read": ["admin"],
      "write": ["admin"],
      "delete": ["admin"]
    },
    "reports": {
      "read": ["viewer", "editor", "admin"],
      "write": ["admin"]
    }
  }
}
```

## 기본 RBAC 정책

### 정책 파일 (rbac.rego)

```rego
package rbac

import data.role_permissions
import data.user_roles

default allow := false

# 사용자가 특정 권한을 가지고 있는지 확인
allow if {
    # 사용자의 역할 가져오기
    some role in user_roles[input.user]

    # 역할의 권한 가져오기
    some permission in role_permissions[role]

    # 요청된 작업과 일치하는지 확인
    permission == input.action
}

# 사용자의 모든 권한 반환
user_permissions[permission] if {
    some role in user_roles[input.user]
    some permission in role_permissions[role]
}

# 사용자의 모든 역할 반환
user_roles_list := roles if {
    roles := user_roles[input.user]
}
```

### 테스트 (rbac_test.rego)

```rego
package rbac_test

import data.rbac

test_admin_can_delete if {
    rbac.allow with input as {"user": "alice", "action": "delete"}
}

test_editor_cannot_delete if {
    not rbac.allow with input as {"user": "bob", "action": "delete"}
}

test_editor_can_write if {
    rbac.allow with input as {"user": "bob", "action": "write"}
}

test_viewer_can_only_read if {
    rbac.allow with input as {"user": "carol", "action": "read"}
    not rbac.allow with input as {"user": "carol", "action": "write"}
    not rbac.allow with input as {"user": "carol", "action": "delete"}
}

test_user_with_multiple_roles if {
    # dave는 editor와 viewer 역할을 가짐
    rbac.allow with input as {"user": "dave", "action": "read"}
    rbac.allow with input as {"user": "dave", "action": "write"}
    not rbac.allow with input as {"user": "dave", "action": "delete"}
}
```

## 리소스 기반 RBAC

### 정책 (resource_rbac.rego)

```rego
package resource_rbac

import data.resource_permissions
import data.user_roles

default allow := false

# 리소스별 권한 확인
allow if {
    # 리소스에 대한 권한 매핑 가져오기
    resource_perms := resource_permissions[input.resource]

    # 해당 작업에 필요한 역할 가져오기
    required_roles := resource_perms[input.action]

    # 사용자의 역할 중 하나가 필요한 역할에 포함되는지 확인
    some user_role in user_roles[input.user]
    user_role in required_roles
}

# 사용자가 특정 리소스에서 수행할 수 있는 작업 목록
allowed_actions[action] if {
    resource_perms := resource_permissions[input.resource]
    some action, required_roles in resource_perms
    some user_role in user_roles[input.user]
    user_role in required_roles
}

# 접근 거부 이유
deny_reason := reason if {
    not allow
    not user_roles[input.user]
    reason := "User not found"
}

deny_reason := reason if {
    not allow
    user_roles[input.user]
    not resource_permissions[input.resource]
    reason := "Resource not found"
}

deny_reason := reason if {
    not allow
    user_roles[input.user]
    resource_permissions[input.resource]
    reason := sprintf("User '%s' does not have permission to '%s' on '%s'", [input.user, input.action, input.resource])
}
```

### 사용 예시

```bash
# 입력
{
  "user": "bob",
  "action": "write",
  "resource": "documents"
}

# 쿼리
opa eval -i input.json -d data.json -d resource_rbac.rego "data.resource_rbac.allow"
# 결과: true

# 허용된 작업 확인
opa eval -i input.json -d data.json -d resource_rbac.rego "data.resource_rbac.allowed_actions"
# 결과: ["read", "write"]
```

## 계층적 RBAC

역할이 다른 역할을 상속하는 계층 구조입니다.

### 데이터 (hierarchical_data.json)

```json
{
  "role_hierarchy": {
    "admin": ["manager"],
    "manager": ["employee"],
    "employee": []
  },
  "role_permissions": {
    "admin": ["manage_system"],
    "manager": ["manage_team"],
    "employee": ["view_dashboard", "submit_report"]
  },
  "user_roles": {
    "alice": ["admin"],
    "bob": ["manager"],
    "carol": ["employee"]
  }
}
```

### 정책 (hierarchical_rbac.rego)

```rego
package hierarchical_rbac

import data.role_hierarchy
import data.role_permissions
import data.user_roles

default allow := false

# 역할의 모든 상속된 역할 계산 (자기 자신 포함)
inherited_roles[role] if {
    some user_role in user_roles[input.user]
    role := reachable_roles[user_role][_]
}

# 역할에서 도달 가능한 모든 역할
reachable_roles[role] := roles if {
    roles := graph.reachable(role_hierarchy, {role})
}

# 사용자의 모든 권한 (상속 포함)
user_permissions[permission] if {
    some role in inherited_roles
    some permission in role_permissions[role]
}

# 권한 확인
allow if {
    input.action in user_permissions
}
```

### 테스트

```rego
package hierarchical_rbac_test

import data.hierarchical_rbac

# admin은 모든 권한을 가짐
test_admin_has_all_permissions if {
    hierarchical_rbac.allow with input as {"user": "alice", "action": "manage_system"}
    hierarchical_rbac.allow with input as {"user": "alice", "action": "manage_team"}
    hierarchical_rbac.allow with input as {"user": "alice", "action": "view_dashboard"}
}

# manager는 employee 권한도 가짐
test_manager_has_employee_permissions if {
    not hierarchical_rbac.allow with input as {"user": "bob", "action": "manage_system"}
    hierarchical_rbac.allow with input as {"user": "bob", "action": "manage_team"}
    hierarchical_rbac.allow with input as {"user": "bob", "action": "view_dashboard"}
}

# employee는 자신의 권한만 가짐
test_employee_limited_permissions if {
    not hierarchical_rbac.allow with input as {"user": "carol", "action": "manage_system"}
    not hierarchical_rbac.allow with input as {"user": "carol", "action": "manage_team"}
    hierarchical_rbac.allow with input as {"user": "carol", "action": "view_dashboard"}
}
```

## 동적 RBAC

런타임에 역할과 권한이 변경될 수 있는 시스템입니다.

### 정책 (dynamic_rbac.rego)

```rego
package dynamic_rbac

import input.context

default allow := false

# 시간 기반 역할 활성화
allow if {
    role := get_active_role
    permission := data.role_permissions[role][_]
    permission == input.action
}

# 현재 시간에 활성화된 역할 가져오기
get_active_role := role if {
    some role in data.user_roles[input.user]
    is_role_active(role)
}

# 역할 활성화 조건 확인
is_role_active(role) if {
    schedule := data.role_schedules[role]
    is_within_schedule(schedule)
}

is_role_active(role) if {
    not data.role_schedules[role]
}

# 스케줄 내 시간인지 확인
is_within_schedule(schedule) if {
    now := time.now_ns()
    [hour, _, _] := time.clock(now)
    hour >= schedule.start_hour
    hour < schedule.end_hour
}

# 위치 기반 권한
allow if {
    input.location in data.allowed_locations[input.user]
    standard_rbac_check
}

standard_rbac_check if {
    some role in data.user_roles[input.user]
    permission := data.role_permissions[role][_]
    permission == input.action
}
```

### 데이터 (dynamic_data.json)

```json
{
  "role_schedules": {
    "night_admin": {
      "start_hour": 22,
      "end_hour": 6
    },
    "day_editor": {
      "start_hour": 9,
      "end_hour": 18
    }
  },
  "allowed_locations": {
    "alice": ["office", "vpn"],
    "bob": ["office"]
  }
}
```

## API 통합 예제

### Python 클라이언트

```python
import requests
from functools import wraps
from flask import Flask, request, g, jsonify

app = Flask(__name__)
OPA_URL = "http://localhost:8181"

def load_rbac_data():
    """RBAC 데이터를 OPA에 로드"""
    data = {
        "role_permissions": {
            "admin": ["read", "write", "delete"],
            "editor": ["read", "write"],
            "viewer": ["read"]
        },
        "user_roles": {
            "alice": ["admin"],
            "bob": ["editor"],
            "carol": ["viewer"]
        }
    }
    requests.put(f"{OPA_URL}/v1/data/rbac", json=data)

def require_permission(action):
    """권한 확인 데코레이터"""
    def decorator(f):
        @wraps(f)
        def decorated(*args, **kwargs):
            user = request.headers.get("X-User")
            if not user:
                return jsonify({"error": "User header required"}), 401

            response = requests.post(
                f"{OPA_URL}/v1/data/rbac/allow",
                json={"input": {"user": user, "action": action}}
            )

            if not response.json().get("result", False):
                return jsonify({"error": "Permission denied"}), 403

            return f(*args, **kwargs)
        return decorated
    return decorator

@app.route("/documents")
@require_permission("read")
def list_documents():
    return jsonify({"documents": [...]})

@app.route("/documents", methods=["POST"])
@require_permission("write")
def create_document():
    return jsonify({"created": True})

@app.route("/documents/<id>", methods=["DELETE"])
@require_permission("delete")
def delete_document(id):
    return jsonify({"deleted": True})
```

### Node.js 클라이언트

```javascript
const axios = require('axios');
const express = require('express');

const app = express();
const OPA_URL = 'http://localhost:8181';

// RBAC 데이터 로드
async function loadRBACData() {
  const data = {
    role_permissions: {
      admin: ['read', 'write', 'delete'],
      editor: ['read', 'write'],
      viewer: ['read']
    },
    user_roles: {
      alice: ['admin'],
      bob: ['editor'],
      carol: ['viewer']
    }
  };

  await axios.put(`${OPA_URL}/v1/data/rbac`, data);
}

// 권한 확인 미들웨어
function requirePermission(action) {
  return async (req, res, next) => {
    const user = req.headers['x-user'];
    if (!user) {
      return res.status(401).json({ error: 'User header required' });
    }

    try {
      const response = await axios.post(
        `${OPA_URL}/v1/data/rbac/allow`,
        { input: { user, action } }
      );

      if (!response.data.result) {
        return res.status(403).json({ error: 'Permission denied' });
      }

      next();
    } catch (error) {
      res.status(500).json({ error: 'Authorization check failed' });
    }
  };
}

app.get('/documents', requirePermission('read'), (req, res) => {
  res.json({ documents: [...] });
});

app.post('/documents', requirePermission('write'), (req, res) => {
  res.json({ created: true });
});

app.delete('/documents/:id', requirePermission('delete'), (req, res) => {
  res.json({ deleted: true });
});

loadRBACData().then(() => {
  app.listen(3000, () => console.log('Server running on port 3000'));
});
```

## 다음 단계

- [HTTP API 보호](./http-api) - HTTP API 보안 정책
- [데이터 필터링](./data-filtering) - 데이터 필터링 예제
