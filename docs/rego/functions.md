---
sidebar_position: 3
---

# 함수

Rego는 다양한 내장 함수를 제공하며, 사용자 정의 함수도 작성할 수 있습니다.

## 사용자 정의 함수

### 기본 함수 정의

```rego
package example

# 단일 인자 함수
is_adult(age) if {
    age >= 18
}

# 다중 인자 함수
full_name(first, last) := concat(" ", [first, last])

# 사용 예시
allow if {
    is_adult(input.user.age)
    name := full_name(input.user.first_name, input.user.last_name)
}
```

### 조건부 반환

```rego
# 조건에 따른 다른 값 반환
grade(score) := "A" if { score >= 90 }
grade(score) := "B" if { score >= 80; score < 90 }
grade(score) := "C" if { score >= 70; score < 80 }
grade(score) := "D" if { score >= 60; score < 70 }
grade(score) := "F" if { score < 60 }

# else 체인 사용
status(code) := "success" if {
    code >= 200
    code < 300
} else := "redirect" if {
    code >= 300
    code < 400
} else := "client_error" if {
    code >= 400
    code < 500
} else := "server_error" if {
    code >= 500
} else := "unknown"
```

### 재귀 함수

```rego
# 재귀를 사용한 리스트 합계
sum_list([]) := 0
sum_list([head | tail]) := head + sum_list(tail)

# 중첩 객체에서 값 찾기
find_value(obj, [key]) := obj[key]
find_value(obj, [key | rest]) := find_value(obj[key], rest)

# 사용 예시
result := find_value(data, ["users", "alice", "email"])
```

## 주요 내장 함수

### 집계 함수

```rego
numbers := [1, 2, 3, 4, 5]

# 합계
total := sum(numbers)  # 15

# 개수
length := count(numbers)  # 5

# 최대/최소
maximum := max(numbers)  # 5
minimum := min(numbers)  # 1

# 정렬
sorted := sort(numbers)  # [1, 2, 3, 4, 5]
```

### 문자열 함수

```rego
text := "Hello, World!"

# 연결
joined := concat(", ", ["a", "b", "c"])  # "a, b, c"

# 포함 여부
has_hello := contains(text, "Hello")  # true

# 시작/끝 확인
starts := startswith(text, "Hello")  # true
ends := endswith(text, "!")  # true

# 분할
parts := split("a,b,c", ",")  # ["a", "b", "c"]

# 치환
replaced := replace(text, "World", "OPA")  # "Hello, OPA!"

# 대소문자 변환
lower := lower(text)  # "hello, world!"
upper := upper(text)  # "HELLO, WORLD!"

# 공백 제거
trimmed := trim("  hello  ", " ")  # "hello"

# 부분 문자열
sub := substring("hello", 1, 3)  # "ell"

# 길이
len := count(text)  # 13

# 형식화
formatted := sprintf("User: %s, Age: %d", ["alice", 30])
# "User: alice, Age: 30"

# 정규식
matched := regex.match(`\d+`, "abc123def")  # true
found := regex.find_n(`\d+`, "a1b2c3", -1)  # ["1", "2", "3"]
```

### 숫자 함수

```rego
# 반올림
rounded := round(3.7)  # 4

# 내림
floored := floor(3.7)  # 3

# 올림
ceiled := ceil(3.2)  # 4

# 절대값
absolute := abs(-5)  # 5

# 나머지
remainder := 17 % 5  # 2

# 범위 확인
in_range := numbers.range(1, 5)  # [1, 2, 3, 4]
```

### 배열/집합 함수

```rego
arr := [1, 2, 3, 4, 5]
set1 := {1, 2, 3}
set2 := {2, 3, 4}

# 배열 슬라이싱
sliced := array.slice(arr, 1, 3)  # [2, 3]

# 배열 연결
concatenated := array.concat([1, 2], [3, 4])  # [1, 2, 3, 4]

# 배열 역순
reversed := array.reverse(arr)  # [5, 4, 3, 2, 1]

# 집합 연산
union := set1 | set2  # {1, 2, 3, 4}
intersection := set1 & set2  # {2, 3}
difference := set1 - set2  # {1}

# 포함 여부
contains_3 := 3 in set1  # true
```

### 객체 함수

```rego
obj := {"a": 1, "b": 2, "c": 3}

# 키 목록
keys := object.keys(obj)  # ["a", "b", "c"]

# 값 목록
values := object.values(obj)  # [1, 2, 3]

# 객체 병합
merged := object.union({"a": 1}, {"b": 2})  # {"a": 1, "b": 2}

# 키 제거
removed := object.remove(obj, ["a"])  # {"b": 2, "c": 3}

# 특정 키만 선택
selected := object.filter(obj, ["a", "b"])  # {"a": 1, "b": 2}

# 객체에서 값 가져오기 (기본값 포함)
value := object.get(obj, "d", "default")  # "default"
```

### 타입 함수

```rego
# 타입 확인
is_string("hello")  # true
is_number(42)  # true
is_boolean(true)  # true
is_array([1, 2])  # true
is_set({1, 2})  # true
is_object({"a": 1})  # true
is_null(null)  # true

# 타입 이름 가져오기
type_name("hello")  # "string"
type_name(42)  # "number"
type_name([1, 2])  # "array"

# 타입 변환
to_number("42")  # 42
```

### 시간 함수

```rego
# 현재 시간 (나노초)
now := time.now_ns()

# 시간 파싱
parsed := time.parse_rfc3339_ns("2024-01-15T10:30:00Z")

# 시간 포맷팅
formatted := time.format(now)

# 날짜 구성요소 추출
[year, month, day] := time.date(now)
[hour, minute, second] := time.clock(now)
weekday := time.weekday(now)  # "Monday", "Tuesday", ...

# 시간 비교
is_past := time.now_ns() > parsed

# 기간 계산
duration := time.parse_duration_ns("1h30m")  # 5400000000000
```

### 암호화/해싱 함수

```rego
# 해싱
md5_hash := crypto.md5("hello")
sha1_hash := crypto.sha1("hello")
sha256_hash := crypto.sha256("hello")

# Base64
encoded := base64.encode("hello")  # "aGVsbG8="
decoded := base64.decode("aGVsbG8=")  # "hello"

# URL 인코딩
url_encoded := urlquery.encode("hello world")  # "hello%20world"
url_decoded := urlquery.decode("hello%20world")  # "hello world"

# JSON
json_str := json.marshal({"a": 1})  # "{\"a\":1}"
json_obj := json.unmarshal("{\"a\":1}")  # {"a": 1}

# YAML
yaml_obj := yaml.unmarshal("a: 1\nb: 2")  # {"a": 1, "b": 2}
```

### JWT 함수

```rego
# JWT 디코딩 (검증 없이)
[header, payload, sig] := io.jwt.decode("eyJ...")

# JWT 검증
valid := io.jwt.verify_hs256(token, secret)
valid := io.jwt.verify_rs256(token, public_key)

# JWT 디코딩 및 검증
[valid, header, payload] := io.jwt.decode_verify(token, {
    "cert": public_key,
    "iss": "expected_issuer",
    "aud": "expected_audience"
})
```

### HTTP 함수

```rego
# HTTP 요청 (외부 데이터 가져오기)
response := http.send({
    "method": "GET",
    "url": "https://api.example.com/data",
    "headers": {"Authorization": "Bearer token"},
    "timeout": "10s"
})

# 응답 처리
data := response.body if {
    response.status_code == 200
}
```

### 네트워크 함수

```rego
# CIDR 확인
in_network := net.cidr_contains("10.0.0.0/8", "10.1.2.3")  # true

# CIDR 병합
merged := net.cidr_merge(["10.0.0.0/24", "10.0.1.0/24"])

# IP 목록에서 CIDR 확인
matches := net.cidr_contains_matches("10.0.0.0/8", ["10.1.2.3", "192.168.1.1"])
```

### 그래프/경로 함수

```rego
# 그래프 정의
graph := {
    "a": ["b", "c"],
    "b": ["d"],
    "c": ["d"],
    "d": []
}

# 도달 가능한 노드
reachable := graph.reachable(graph, {"a"})  # {"a", "b", "c", "d"}

# 경로 찾기
path := graph.reachable_paths(graph, {"a"}, {"d"})
```

## 함수 사용 모범 사례

### 1. 명확한 이름 사용

```rego
# 좋은 예
is_valid_email(email) if { ... }
calculate_discount(price, percentage) := ...

# 나쁜 예
check(x) if { ... }
calc(a, b) := ...
```

### 2. 단일 책임 원칙

```rego
# 좋은 예 - 각 함수가 하나의 작업만 수행
is_admin(user) if { user.role == "admin" }
is_active(user) if { user.status == "active" }
is_verified(user) if { user.verified == true }

can_delete(user) if {
    is_admin(user)
    is_active(user)
    is_verified(user)
}

# 나쁜 예 - 하나의 함수에 모든 로직
can_delete(user) if {
    user.role == "admin"
    user.status == "active"
    user.verified == true
}
```

### 3. 재사용 가능한 유틸리티

```rego
package utils

# 범위 확인 유틸리티
in_range(value, min, max) if {
    value >= min
    value <= max
}

# 비어있지 않은 문자열 확인
not_empty(s) if {
    count(s) > 0
}

# 이메일 형식 확인
valid_email(email) if {
    regex.match(`^[\w.]+@[\w.]+\.\w+$`, email)
}
```

## 다음 단계

- [테스트](./testing) - 정책 테스트 방법
