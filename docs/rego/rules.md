---
sidebar_position: 2
---

# 규칙 작성

Rego에서 규칙은 정책의 핵심 구성 요소입니다. 이 문서에서는 다양한 규칙 패턴과 모범 사례를 설명합니다.

## 규칙의 종류

### 완전 규칙 (Complete Rules)

단일 값을 생성합니다. 조건이 충족되지 않으면 정의되지 않습니다 (undefined).

```rego
package example

# 기본값 없는 완전 규칙
allow if {
    input.user.role == "admin"
}

# 기본값 있는 완전 규칙
default allow := false

allow if {
    input.user.role == "admin"
}
```

### 부분 규칙 (Partial Rules)

집합(Set) 또는 객체(Object)를 점진적으로 구축합니다.

```rego
# 집합 규칙 - contains 키워드 사용
violations contains msg if {
    input.password == ""
    msg := "Password is required"
}

violations contains msg if {
    count(input.password) < 8
    msg := "Password must be at least 8 characters"
}

# 객체 규칙
user_info[key] := value if {
    key := "name"
    value := input.user.name
}

user_info[key] := value if {
    key := "role"
    value := input.user.role
}
```

## 기본값 (Default)

조건이 충족되지 않을 때 반환할 기본값을 정의합니다:

```rego
# 불리언 기본값
default allow := false

# 문자열 기본값
default message := "Access denied"

# 객체 기본값
default response := {"allowed": false, "reason": "No matching rule"}
```

:::caution 주의
기본값은 해당 규칙이 정의되지 않을 때만 사용됩니다. 규칙이 `false`를 명시적으로 반환하면 기본값이 사용되지 않습니다.
:::

## 헬퍼 규칙

복잡한 로직을 재사용 가능한 작은 규칙으로 분해합니다:

```rego
package authz

default allow := false

# 메인 규칙
allow if {
    is_authenticated
    is_authorized
}

# 헬퍼 규칙: 인증 확인
is_authenticated if {
    input.user.token != ""
    not token_expired
}

# 헬퍼 규칙: 토큰 만료 확인
token_expired if {
    input.user.token_expiry < time.now_ns()
}

# 헬퍼 규칙: 권한 확인
is_authorized if {
    required_permission := required_permissions[input.action]
    has_permission(input.user, required_permission)
}

# 필요 권한 매핑
required_permissions := {
    "read": "viewer",
    "write": "editor",
    "delete": "admin"
}

# 권한 확인 함수
has_permission(user, permission) if {
    some role in user.roles
    role == permission
}
```

## 논리 연산 패턴

### AND (모든 조건 충족)

```rego
# 같은 규칙 본문 내의 조건들은 AND로 평가
allow if {
    input.method == "GET"           # AND
    input.path == "/api/public"     # AND
    input.authenticated == true     # AND
}
```

### OR (하나 이상 충족)

```rego
# 같은 이름의 여러 규칙은 OR로 평가
allow if {
    input.user.role == "admin"
}

allow if {
    input.user.role == "superuser"
}

# 또는 in 연산자 사용
allow if {
    input.user.role in {"admin", "superuser", "root"}
}
```

### NOT (부정)

```rego
# not 키워드 사용
allow if {
    not is_blocked
}

is_blocked if {
    input.user.status == "blocked"
}

# 또는 직접 확인
allow if {
    input.user.status != "blocked"
}
```

## 조건부 값 할당

```rego
# if-else 패턴
access_level := "full" if {
    input.user.role == "admin"
} else := "limited" if {
    input.user.role == "user"
} else := "none"

# 다중 조건 값 할당
message := "Welcome, admin!" if {
    input.user.role == "admin"
}

message := "Hello, user!" if {
    input.user.role == "user"
}

message := "Access denied" if {
    not input.user.role in {"admin", "user"}
}
```

## 데이터 검증 패턴

### 필수 필드 검사

```rego
# 필수 필드가 누락된 경우 오류 생성
errors contains error if {
    not input.name
    error := "name is required"
}

errors contains error if {
    not input.email
    error := "email is required"
}

# 유효성 검사 통과 여부
valid if {
    count(errors) == 0
}
```

### 형식 검증

```rego
# 이메일 형식 검증
valid_email if {
    regex.match(`^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$`, input.email)
}

# 날짜 형식 검증
valid_date if {
    regex.match(`^\d{4}-\d{2}-\d{2}$`, input.date)
}

# 범위 검증
valid_age if {
    input.age >= 0
    input.age <= 150
}
```

### 중첩 데이터 검증

```rego
# 중첩된 객체 검증
valid_address if {
    input.address.street
    input.address.city
    input.address.country
    count(input.address.zip) == 5
}

# 배열 요소 검증
all_items_valid if {
    every item in input.items {
        item.id
        item.quantity > 0
        item.price >= 0
    }
}
```

## RBAC 패턴

```rego
package rbac

import data.role_permissions
import data.user_roles

default allow := false

# 사용자가 요청한 작업에 대한 권한이 있는지 확인
allow if {
    some role in user_roles[input.user]
    some permission in role_permissions[role]
    permission == input.action
}

# 외부 데이터 예시
# data.json:
# {
#   "role_permissions": {
#     "admin": ["read", "write", "delete"],
#     "editor": ["read", "write"],
#     "viewer": ["read"]
#   },
#   "user_roles": {
#     "alice": ["admin"],
#     "bob": ["editor"],
#     "carol": ["viewer"]
#   }
# }
```

## ABAC 패턴

```rego
package abac

default allow := false

# 속성 기반 접근 제어
allow if {
    # 시간 조건
    is_business_hours

    # 위치 조건
    is_allowed_location

    # 리소스 소유권
    is_owner_or_admin
}

is_business_hours if {
    now := time.now_ns()
    [hour, _, _] := time.clock(now)
    hour >= 9
    hour < 18
}

is_allowed_location if {
    input.user.location in {"office", "vpn"}
}

is_owner_or_admin if {
    input.user.id == input.resource.owner_id
}

is_owner_or_admin if {
    input.user.role == "admin"
}
```

## 에러 처리 패턴

```rego
package validation

# 성공/실패 결과 구조
result := {"allowed": true} if {
    count(errors) == 0
}

result := {"allowed": false, "errors": errors} if {
    count(errors) > 0
}

# 에러 수집
errors contains error if {
    not input.user
    error := {"code": "MISSING_USER", "message": "User is required"}
}

errors contains error if {
    input.amount < 0
    error := {"code": "INVALID_AMOUNT", "message": "Amount must be positive"}
}

errors contains error if {
    input.amount > input.user.balance
    error := {"code": "INSUFFICIENT_BALANCE", "message": "Insufficient balance"}
}
```

## 다음 단계

- [함수](./functions) - 내장 함수와 사용자 정의 함수
- [테스트](./testing) - 정책 테스트 방법
