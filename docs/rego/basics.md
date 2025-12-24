---
sidebar_position: 1
---

# Rego 기본 문법

Rego는 OPA의 정책 작성을 위한 선언적 언어입니다. 이 문서에서는 Rego의 기본 개념과 문법을 설명합니다.

## 패키지와 임포트

### 패키지 선언

모든 Rego 파일은 패키지 선언으로 시작합니다:

```rego
package myapp.authz
```

패키지 이름은 점(.)으로 구분된 계층 구조를 가집니다. 이는 정책을 조직화하고 네임스페이스 충돌을 방지합니다.

### 임포트

다른 패키지의 규칙이나 데이터를 참조할 때 사용합니다:

```rego
package myapp.authz

import data.users
import data.roles
import input.request

# 별칭 사용
import data.permissions as perms
```

## 데이터 타입

Rego는 JSON과 호환되는 데이터 타입을 지원합니다:

### 스칼라 값

```rego
# 문자열
name := "alice"

# 숫자
age := 30
pi := 3.14159

# 불리언
active := true

# Null
empty := null
```

### 복합 타입

```rego
# 배열 (Array)
fruits := ["apple", "banana", "cherry"]

# 집합 (Set) - 중복 없는 고유한 값들의 모음
unique_ids := {1, 2, 3, 4, 5}

# 객체 (Object)
user := {
    "name": "alice",
    "role": "admin",
    "active": true
}
```

## 변수와 할당

### 할당 연산자 (:=)

변수에 값을 할당합니다:

```rego
# 지역 변수 할당
x := 10
name := "alice"
user := input.user
```

### 통합 연산자 (=)

양쪽이 같은지 확인하고, 변수에 값을 바인딩합니다:

```rego
# 패턴 매칭과 바인딩
[x, y] = [1, 2]  # x = 1, y = 2

# 객체 분해
{"name": n, "age": a} = {"name": "alice", "age": 30}
# n = "alice", a = 30
```

### 비교 연산자 (==)

두 값이 같은지만 확인합니다:

```rego
1 == 1  # true
"a" == "b"  # false
```

## 규칙 (Rules)

### 완전 규칙 (Complete Rules)

단일 값을 생성하는 규칙:

```rego
# 기본값 정의
default allow := false

# 조건부 규칙
allow if {
    input.user.role == "admin"
}

# 값 할당 규칙
greeting := msg if {
    msg := concat(" ", ["Hello", input.user.name])
}
```

### 부분 규칙 (Partial Rules)

집합이나 객체를 생성하는 규칙:

```rego
# 집합 생성
admin_users contains user if {
    some user in data.users
    user.role == "admin"
}

# 객체 생성
user_roles[name] := role if {
    some user in data.users
    name := user.name
    role := user.role
}
```

## 조건문

### if 키워드

```rego
allow if {
    input.method == "GET"
    input.path == "/public"
}
```

### 여러 조건 (AND)

중괄호 안의 모든 조건이 참이어야 합니다:

```rego
allow if {
    input.user.role == "admin"      # 조건 1
    input.user.active == true       # 조건 2 (AND)
    input.request.method == "GET"   # 조건 3 (AND)
}
```

### 여러 규칙 (OR)

같은 이름의 여러 규칙은 OR로 평가됩니다:

```rego
# 관리자이거나
allow if {
    input.user.role == "admin"
}

# 소유자이거나
allow if {
    input.user.id == input.resource.owner_id
}

# 공개 리소스인 경우
allow if {
    input.resource.public == true
}
```

### NOT 연산

```rego
# not 키워드 사용
deny if {
    not input.user.verified
}

# 명시적 false 확인
deny if {
    input.user.banned == true
}
```

## 반복과 순회

### some 키워드

컬렉션을 순회합니다:

```rego
# 배열 순회
has_admin if {
    some user in input.users
    user.role == "admin"
}

# 인덱스와 함께 순회
indexed_users[i] := user.name if {
    some i, user in input.users
}

# 객체 순회
all_permissions contains perm if {
    some role, permissions in data.role_permissions
    some perm in permissions
}
```

### every 키워드

모든 요소가 조건을 만족하는지 확인:

```rego
# 모든 사용자가 활성 상태인지 확인
all_active if {
    every user in input.users {
        user.active == true
    }
}

# 모든 포트가 허용된 범위 내인지 확인
valid_ports if {
    every port in input.ports {
        port >= 1024
        port <= 65535
    }
}
```

## 컴프리헨션 (Comprehensions)

### 배열 컴프리헨션

```rego
# 조건에 맞는 요소로 배열 생성
admin_names := [name |
    some user in data.users
    user.role == "admin"
    name := user.name
]
```

### 집합 컴프리헨션

```rego
# 중복 없는 역할 집합 생성
unique_roles := {role |
    some user in data.users
    role := user.role
}
```

### 객체 컴프리헨션

```rego
# 사용자 ID를 키로 하는 객체 생성
users_by_id := {id: user |
    some user in data.users
    id := user.id
}
```

## 문자열 연산

```rego
# 문자열 연결
full_name := concat(" ", [first_name, last_name])

# 문자열 포함 확인
contains_admin if {
    contains(input.role, "admin")
}

# 문자열 시작/끝 확인
is_api_path if {
    startswith(input.path, "/api/")
}

# 정규식
valid_email if {
    regex.match(`^[\w.]+@[\w.]+\.\w+$`, input.email)
}

# 문자열 분할
path_parts := split(input.path, "/")

# 대소문자 변환
lower_name := lower(input.name)
upper_name := upper(input.name)
```

## 숫자 연산

```rego
# 기본 연산
sum := 1 + 2
diff := 5 - 3
product := 4 * 5
quotient := 10 / 2

# 나머지
remainder := 17 % 5  # 2

# 비교
greater if { a > b }
less_equal if { a <= b }

# 범위 확인
in_range if {
    input.value >= 0
    input.value <= 100
}
```

## 다음 단계

- [규칙 작성](./rules) - 다양한 규칙 패턴 배우기
- [함수](./functions) - 내장 함수와 사용자 정의 함수
- [테스트](./testing) - 정책 테스트 방법
