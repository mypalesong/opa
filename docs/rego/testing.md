---
sidebar_position: 4
---

# 테스트

OPA는 정책 테스트를 위한 내장 프레임워크를 제공합니다. 테스트를 통해 정책이 예상대로 동작하는지 검증할 수 있습니다.

## 테스트 기본

### 테스트 파일 구조

테스트 파일은 `_test.rego` 접미사를 사용합니다:

```
policies/
├── authz.rego
├── authz_test.rego
├── validation.rego
└── validation_test.rego
```

### 테스트 규칙 작성

테스트 규칙은 `test_` 접두사로 시작합니다:

```rego
package authz_test

import data.authz

# 관리자 접근 테스트
test_admin_allowed if {
    authz.allow with input as {
        "user": {"role": "admin"},
        "action": "delete"
    }
}

# 일반 사용자 거부 테스트
test_user_denied if {
    not authz.allow with input as {
        "user": {"role": "user"},
        "action": "delete"
    }
}
```

### 테스트 실행

```bash
# 모든 테스트 실행
opa test ./policies/

# 상세 출력
opa test -v ./policies/

# 특정 파일 테스트
opa test ./policies/authz_test.rego

# 특정 테스트만 실행 (정규식)
opa test -v --run "test_admin" ./policies/
```

## with 키워드

`with` 키워드를 사용하여 테스트 시 데이터를 주입합니다:

```rego
package authz_test

import data.authz

# input 대체
test_with_input if {
    authz.allow with input as {
        "user": {"role": "admin"}
    }
}

# data 대체
test_with_data if {
    authz.allow with input as {"user": "alice"}
                with data.users as {"alice": {"role": "admin"}}
}

# 규칙 대체
test_with_mock if {
    authz.allow with input as {"user": "alice"}
                with authz.is_admin as true
}

# 여러 값 대체
test_with_multiple if {
    result := authz.allow with input as {"user": "alice"}
                          with data.roles as ["admin", "user"]
                          with time.now_ns as 1609459200000000000
}
```

## 테스트 패턴

### 긍정 테스트 (Positive Tests)

조건이 충족될 때 허용되는지 확인:

```rego
package authz_test

import data.authz

test_admin_can_read if {
    authz.allow with input as {
        "user": {"role": "admin"},
        "action": "read",
        "resource": "/documents/123"
    }
}

test_admin_can_write if {
    authz.allow with input as {
        "user": {"role": "admin"},
        "action": "write",
        "resource": "/documents/123"
    }
}

test_admin_can_delete if {
    authz.allow with input as {
        "user": {"role": "admin"},
        "action": "delete",
        "resource": "/documents/123"
    }
}
```

### 부정 테스트 (Negative Tests)

조건이 충족되지 않을 때 거부되는지 확인:

```rego
test_guest_cannot_write if {
    not authz.allow with input as {
        "user": {"role": "guest"},
        "action": "write",
        "resource": "/documents/123"
    }
}

test_anonymous_denied if {
    not authz.allow with input as {
        "action": "read",
        "resource": "/documents/123"
    }
}
```

### 값 검증 테스트

반환 값이 예상과 일치하는지 확인:

```rego
package validation_test

import data.validation

test_error_messages if {
    errors := validation.errors with input as {
        "name": "",
        "email": "invalid-email"
    }

    count(errors) == 2
    "name is required" in errors
    "invalid email format" in errors
}

test_no_errors_for_valid_input if {
    errors := validation.errors with input as {
        "name": "Alice",
        "email": "alice@example.com"
    }

    count(errors) == 0
}
```

### 경계값 테스트

경계 조건을 테스트:

```rego
package limits_test

import data.limits

# 최소값 테스트
test_min_age_allowed if {
    limits.valid_age with input as {"age": 18}
}

test_below_min_age_denied if {
    not limits.valid_age with input as {"age": 17}
}

# 최대값 테스트
test_max_items_allowed if {
    limits.valid_cart with input as {"items": 100}
}

test_above_max_items_denied if {
    not limits.valid_cart with input as {"items": 101}
}

# 빈 값 테스트
test_empty_list if {
    limits.valid_cart with input as {"items": 0}
}
```

### 테이블 기반 테스트

여러 케이스를 체계적으로 테스트:

```rego
package authz_test

import data.authz

# 테스트 케이스 정의
test_cases := [
    {"role": "admin", "action": "delete", "expected": true},
    {"role": "admin", "action": "write", "expected": true},
    {"role": "admin", "action": "read", "expected": true},
    {"role": "editor", "action": "delete", "expected": false},
    {"role": "editor", "action": "write", "expected": true},
    {"role": "editor", "action": "read", "expected": true},
    {"role": "viewer", "action": "delete", "expected": false},
    {"role": "viewer", "action": "write", "expected": false},
    {"role": "viewer", "action": "read", "expected": true},
]

# 모든 케이스 테스트
test_all_cases if {
    every case in test_cases {
        result := authz.allow with input as {
            "user": {"role": case.role},
            "action": case.action
        }
        result == case.expected
    }
}
```

## 테스트 헬퍼

### 공통 입력 생성

```rego
package test_helpers

# 기본 사용자 입력 생성
default_user(role) := {
    "id": "test-user-123",
    "role": role,
    "active": true
}

# 기본 요청 입력 생성
default_request(method, path) := {
    "method": method,
    "path": path,
    "headers": {"Content-Type": "application/json"}
}

# 완전한 입력 생성
make_input(role, method, path) := {
    "user": default_user(role),
    "request": default_request(method, path)
}
```

### 헬퍼 사용

```rego
package authz_test

import data.authz
import data.test_helpers

test_admin_get if {
    input := test_helpers.make_input("admin", "GET", "/api/users")
    authz.allow with input as input
}

test_viewer_post_denied if {
    input := test_helpers.make_input("viewer", "POST", "/api/users")
    not authz.allow with input as input
}
```

## 커버리지

### 커버리지 리포트 생성

```bash
# 커버리지와 함께 테스트 실행
opa test --coverage ./policies/

# 상세 커버리지 리포트
opa test --coverage --format=json ./policies/

# 임계값 설정 (실패 조건)
opa test --coverage --threshold=80 ./policies/
```

### 커버리지 출력 예시

```
PASS: 15/15

+---------------------+----------+
|       Policy        | Coverage |
+---------------------+----------+
| data.authz          |   95.2%  |
| data.validation     |   88.7%  |
| data.utils          |  100.0%  |
+---------------------+----------+
```

## 벤치마크

### 성능 테스트

```bash
# 벤치마크 실행
opa bench -d ./policies/ 'data.authz.allow' < input.json

# 반복 횟수 지정
opa bench --count 1000 -d ./policies/ 'data.authz.allow' < input.json
```

### 벤치마크 출력 예시

```
+-------------------------------------------+
| samples | min   | max   | mean  | std dev |
+---------+-------+-------+-------+---------+
| 10000   | 12µs  | 45µs  | 18µs  | 3.2µs   |
+-------------------------------------------+
```

## CI/CD 통합

### GitHub Actions 예시

```yaml
name: OPA Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup OPA
        uses: open-policy-agent/setup-opa@v2
        with:
          version: latest

      - name: Run OPA Tests
        run: opa test -v ./policies/

      - name: Check Coverage
        run: opa test --coverage --threshold=80 ./policies/

      - name: Format Check
        run: opa fmt --diff ./policies/

      - name: Lint Check
        run: opa check --strict ./policies/
```

### GitLab CI 예시

```yaml
stages:
  - test

opa-test:
  stage: test
  image: openpolicyagent/opa:latest
  script:
    - opa test -v ./policies/
    - opa test --coverage --threshold=80 ./policies/
    - opa fmt --diff ./policies/
    - opa check --strict ./policies/
```

## 모범 사례

### 1. 테스트 명명 규칙

```rego
# 좋은 예 - 무엇을 테스트하는지 명확
test_admin_can_delete_any_document if { ... }
test_user_cannot_delete_others_document if { ... }
test_owner_can_delete_own_document if { ... }

# 나쁜 예 - 불명확한 이름
test_1 if { ... }
test_delete if { ... }
```

### 2. 독립적인 테스트

```rego
# 좋은 예 - 각 테스트가 독립적
test_case_a if {
    result := my_rule with input as {...}
    result == expected_a
}

test_case_b if {
    result := my_rule with input as {...}
    result == expected_b
}

# 나쁜 예 - 테스트 간 의존성
# (OPA는 테스트 실행 순서를 보장하지 않음)
```

### 3. 실패 메시지 포함

```rego
test_validation_errors if {
    errors := validation.errors with input as invalid_input

    # 조건이 실패하면 디버깅이 어려움
    # count(errors) == 2

    # 더 나은 방법: trace 사용
    trace(sprintf("errors: %v", [errors]))
    count(errors) == 2
}
```

## 다음 단계

- [Kubernetes 통합](../integration/kubernetes) - Kubernetes에서 OPA 사용하기
- [API 통합](../integration/api) - REST API와 OPA 연동
