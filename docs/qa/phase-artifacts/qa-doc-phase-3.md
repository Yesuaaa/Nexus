| ID         | Problem                                                                                                                                                        | Result  | Fix     |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ------- |
| NEG-P3-001 | GET /api/public/services with page query set to 0. Expected HTTP 400 or 422 and a JSON error.                                                                  | Pending | Pending |
| NEG-P3-002 | GET /api/public/services with page query set to -1. Expected HTTP 400 or 422 and a JSON error.                                                                 | Pending | Pending |
| NEG-P3-003 | GET /api/public/services with page query set to 1.5. Expected HTTP 400 or 422 and a JSON error.                                                                | Pending | Pending |
| NEG-P3-004 | GET /api/public/services with page query set to word. Expected HTTP 400 or 422 and a JSON error.                                                               | Pending | Pending |
| NEG-P3-005 | GET /api/public/services with repeated page query producing an array. Expected HTTP 400 or 422 and a JSON error.                                               | Pending | Pending |
| NEG-P3-006 | GET /api/public/services with unsupported category marker. Expected HTTP 400 or 422 and a JSON error.                                                          | Pending | Pending |
| NEG-P3-007 | GET /api/public/services with search longer than 120 characters. Expected HTTP 400 or 422 and a JSON error.                                                    | Pending | Pending |
| NEG-P3-008 | GET /api/public/services/:id with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                                     | Pending | Pending |
| NEG-P3-009 | GET /api/public/services/:id with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                                | Pending | Pending |
| NEG-P3-010 | GET /api/public/services/:id with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                                      | Pending | Pending |
| NEG-P3-011 | POST /api/public/services/:id/inquiries with malformed JSON document. Expected HTTP 400 and a JSON error.                                                      | Pending | Pending |
| NEG-P3-012 | POST /api/public/services/:id/inquiries with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                                         | Pending | Pending |
| NEG-P3-013 | POST /api/public/services/:id/inquiries with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                                    | Pending | Pending |
| NEG-P3-014 | POST /api/public/services/:id/inquiries with number as the entire JSON body. Expected HTTP 400 and a JSON error.                                               | Pending | Pending |
| NEG-P3-015 | POST /api/public/services/:id/inquiries with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                          | Pending | Pending |
| NEG-P3-016 | POST /api/public/services/:id/inquiries with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                     | Pending | Pending |
| NEG-P3-017 | POST /api/public/services/:id/inquiries with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                           | Pending | Pending |
| NEG-P3-018 | POST /api/public/services/:id/inquiries with email omitted. Expected HTTP 400 or 422 and a JSON error.                                                         | Pending | Pending |
| NEG-P3-019 | POST /api/public/services/:id/inquiries with email empty. Expected HTTP 400 or 422 and a JSON error.                                                           | Pending | Pending |
| NEG-P3-020 | POST /api/public/services/:id/inquiries with email whitespace only. Expected HTTP 400 or 422 and a JSON error.                                                 | Pending | Pending |
| NEG-P3-021 | POST /api/public/services/:id/inquiries with email sent as a number. Expected HTTP 400 or 422 and a JSON error.                                                | Pending | Pending |
| NEG-P3-022 | POST /api/public/services/:id/inquiries with email longer than 254 characters. Expected HTTP 400 or 422 and a JSON error.                                      | Pending | Pending |
| NEG-P3-023 | POST /api/public/services/:id/inquiries with email missing domain. Expected HTTP 400 or 422 and a JSON error.                                                  | Pending | Pending |
| NEG-P3-024 | POST /api/public/services/:id/inquiries with email containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                                 | Pending | Pending |
| NEG-P3-025 | GET /api/service-inquiries with missing Authorization header. Expected HTTP 401 and a JSON error.                                                              | Pending | Pending |
| NEG-P3-026 | GET /api/service-inquiries with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                               | Pending | Pending |
| NEG-P3-027 | GET /api/service-inquiries with page query set to 0. Expected HTTP 400 or 422 and a JSON error.                                                                | Pending | Pending |
| NEG-P3-028 | GET /api/service-inquiries with page query set to -1. Expected HTTP 400 or 422 and a JSON error.                                                               | Pending | Pending |
| NEG-P3-029 | GET /api/service-inquiries with page query set to 1.5. Expected HTTP 400 or 422 and a JSON error.                                                              | Pending | Pending |
| NEG-P3-030 | GET /api/service-inquiries with page query set to word. Expected HTTP 400 or 422 and a JSON error.                                                             | Pending | Pending |
| NEG-P3-031 | GET /api/service-inquiries with repeated page query producing an array. Expected HTTP 400 or 422 and a JSON error.                                             | Pending | Pending |
| NEG-P3-032 | PATCH /api/service-inquiries/:id with missing Authorization header. Expected HTTP 401 and a JSON error.                                                        | Pending | Pending |
| NEG-P3-033 | PATCH /api/service-inquiries/:id with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                         | Pending | Pending |
| NEG-P3-034 | PATCH /api/service-inquiries/:id with malformed JSON document. Expected HTTP 400 and a JSON error.                                                             | Pending | Pending |
| NEG-P3-035 | PATCH /api/service-inquiries/:id with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                                                | Pending | Pending |
| NEG-P3-036 | PATCH /api/service-inquiries/:id with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                                           | Pending | Pending |
| NEG-P3-037 | PATCH /api/service-inquiries/:id with number as the entire JSON body. Expected HTTP 400 and a JSON error.                                                      | Pending | Pending |
| NEG-P3-038 | PATCH /api/service-inquiries/:id with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                                 | Pending | Pending |
| NEG-P3-039 | PATCH /api/service-inquiries/:id with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                            | Pending | Pending |
| NEG-P3-040 | PATCH /api/service-inquiries/:id with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                                  | Pending | Pending |
| NEG-P3-041 | PATCH /api/service-inquiries/:id with version omitted. Expected HTTP 400 or 422 and a JSON error.                                                              | Pending | Pending |
| NEG-P3-042 | PATCH /api/service-inquiries/:id with version negative. Expected HTTP 400 or 422 and a JSON error.                                                             | Pending | Pending |
| NEG-P3-043 | PATCH /api/service-inquiries/:id with version sent as text. Expected HTTP 400 or 422 and a JSON error.                                                         | Pending | Pending |
| NEG-P3-044 | PATCH /api/service-inquiries/:id with status outside allowed values. Expected HTTP 400 or 422 and a JSON error.                                                | Pending | Pending |
| NEG-P3-045 | GET /api/services/available with missing Authorization header. Expected HTTP 401 and a JSON error.                                                             | Pending | Pending |
| NEG-P3-046 | GET /api/services/available with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                              | Pending | Pending |
| NEG-P3-047 | GET /api/services with missing Authorization header. Expected HTTP 401 and a JSON error.                                                                       | Pending | Pending |
| NEG-P3-048 | GET /api/services with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                                        | Pending | Pending |
| NEG-P3-049 | GET /api/services/:id/specialists/:specialistId with missing Authorization header. Expected HTTP 401 and a JSON error.                                         | Pending | Pending |
| NEG-P3-050 | GET /api/services/:id/specialists/:specialistId with malformed bearer credential. Expected HTTP 401 and a JSON error.                                          | Pending | Pending |
| NEG-P3-051 | GET /api/services/:id/specialists/:specialistId with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                  | Pending | Pending |
| NEG-P3-052 | GET /api/services/:id/specialists/:specialistId with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.             | Pending | Pending |
| NEG-P3-053 | GET /api/services/:id/specialists/:specialistId with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                   | Pending | Pending |
| NEG-P3-054 | GET /api/services/:id/specialists/:specialistId with specialistId path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.        | Pending | Pending |
| NEG-P3-055 | GET /api/services/:id/specialists/:specialistId with specialistId path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.   | Pending | Pending |
| NEG-P3-056 | GET /api/services/:id/specialists/:specialistId with specialistId path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.         | Pending | Pending |
| NEG-P3-057 | GET /api/services/:id/specialists with missing Authorization header. Expected HTTP 401 and a JSON error.                                                       | Pending | Pending |
| NEG-P3-058 | GET /api/services/:id/specialists with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                        | Pending | Pending |
| NEG-P3-059 | GET /api/services/:id/specialists with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                                | Pending | Pending |
| NEG-P3-060 | GET /api/services/:id/specialists with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                           | Pending | Pending |
| NEG-P3-061 | GET /api/services/:id/specialists with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                                 | Pending | Pending |
| NEG-P3-062 | GET /api/services/:id with missing Authorization header. Expected HTTP 401 and a JSON error.                                                                   | Pending | Pending |
| NEG-P3-063 | GET /api/services/:id with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                                    | Pending | Pending |
| NEG-P3-064 | GET /api/services/:id with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                                            | Pending | Pending |
| NEG-P3-065 | GET /api/services/:id with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                                       | Pending | Pending |
| NEG-P3-066 | GET /api/services/:id with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                                             | Pending | Pending |
| NEG-P3-067 | POST /api/services with missing Authorization header. Expected HTTP 401 and a JSON error.                                                                      | Pending | Pending |
| NEG-P3-068 | POST /api/services with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                                       | Pending | Pending |
| NEG-P3-069 | POST /api/services with malformed JSON document. Expected HTTP 400 and a JSON error.                                                                           | Pending | Pending |
| NEG-P3-070 | POST /api/services with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                                                              | Pending | Pending |
| NEG-P3-071 | POST /api/services with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                                                         | Pending | Pending |
| NEG-P3-072 | POST /api/services with number as the entire JSON body. Expected HTTP 400 and a JSON error.                                                                    | Pending | Pending |
| NEG-P3-073 | POST /api/services with name empty. Expected HTTP 400 or 422 and a JSON error.                                                                                 | Pending | Pending |
| NEG-P3-074 | POST /api/services with name whitespace only. Expected HTTP 400 or 422 and a JSON error.                                                                       | Pending | Pending |
| NEG-P3-075 | POST /api/services with name sent as an object. Expected HTTP 400 or 422 and a JSON error.                                                                     | Pending | Pending |
| NEG-P3-076 | POST /api/services with name omitted. Expected HTTP 400 or 422 and a JSON error.                                                                               | Pending | Pending |
| NEG-P3-077 | PUT /api/services/:id with missing Authorization header. Expected HTTP 401 and a JSON error.                                                                   | Pending | Pending |
| NEG-P3-078 | PUT /api/services/:id with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                                    | Pending | Pending |
| NEG-P3-079 | PUT /api/services/:id with malformed JSON document. Expected HTTP 400 and a JSON error.                                                                        | Pending | Pending |
| NEG-P3-080 | PUT /api/services/:id with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                                                           | Pending | Pending |
| NEG-P3-081 | PUT /api/services/:id with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                                                      | Pending | Pending |
| NEG-P3-082 | PUT /api/services/:id with number as the entire JSON body. Expected HTTP 400 and a JSON error.                                                                 | Pending | Pending |
| NEG-P3-083 | PUT /api/services/:id with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                                            | Pending | Pending |
| NEG-P3-084 | PUT /api/services/:id with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                                       | Pending | Pending |
| NEG-P3-085 | PUT /api/services/:id with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                                             | Pending | Pending |
| NEG-P3-086 | PUT /api/services/:id with name empty. Expected HTTP 400 or 422 and a JSON error.                                                                              | Pending | Pending |
| NEG-P3-087 | PUT /api/services/:id with name whitespace only. Expected HTTP 400 or 422 and a JSON error.                                                                    | Pending | Pending |
| NEG-P3-088 | PUT /api/services/:id with name sent as an object. Expected HTTP 400 or 422 and a JSON error.                                                                  | Pending | Pending |
| NEG-P3-089 | PATCH /api/services/:id/status with missing Authorization header. Expected HTTP 401 and a JSON error.                                                          | Pending | Pending |
| NEG-P3-090 | PATCH /api/services/:id/status with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                           | Pending | Pending |
| NEG-P3-091 | PATCH /api/services/:id/status with malformed JSON document. Expected HTTP 400 and a JSON error.                                                               | Pending | Pending |
| NEG-P3-092 | PATCH /api/services/:id/status with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                                                  | Pending | Pending |
| NEG-P3-093 | PATCH /api/services/:id/status with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                                             | Pending | Pending |
| NEG-P3-094 | PATCH /api/services/:id/status with number as the entire JSON body. Expected HTTP 400 and a JSON error.                                                        | Pending | Pending |
| NEG-P3-095 | PATCH /api/services/:id/status with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                                   | Pending | Pending |
| NEG-P3-096 | PATCH /api/services/:id/status with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                              | Pending | Pending |
| NEG-P3-097 | PATCH /api/services/:id/status with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                                    | Pending | Pending |
| NEG-P3-098 | PATCH /api/services/:id/status with isActive omitted. Expected HTTP 400 or 422 and a JSON error.                                                               | Pending | Pending |
| NEG-P3-099 | PATCH /api/services/:id/status with isActive sent as text. Expected HTTP 400 or 422 and a JSON error.                                                          | Pending | Pending |
| NEG-P3-100 | PATCH /api/services/:id/status with isActive sent as a number. Expected HTTP 400 or 422 and a JSON error.                                                      | Pending | Pending |
| NEG-P3-101 | DELETE /api/services/:id with missing Authorization header. Expected HTTP 401 and a JSON error.                                                                | Pending | Pending |
| NEG-P3-102 | DELETE /api/services/:id with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                                 | Pending | Pending |
| NEG-P3-103 | DELETE /api/services/:id with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                                         | Pending | Pending |
| NEG-P3-104 | DELETE /api/services/:id with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                                    | Pending | Pending |
| NEG-P3-105 | DELETE /api/services/:id with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                                          | Pending | Pending |
| NEG-P3-106 | GET /api/service-requests with missing Authorization header. Expected HTTP 401 and a JSON error.                                                               | Pending | Pending |
| NEG-P3-107 | GET /api/service-requests with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                                | Pending | Pending |
| NEG-P3-108 | GET /api/service-requests/:id with missing Authorization header. Expected HTTP 401 and a JSON error.                                                           | Pending | Pending |
| NEG-P3-109 | GET /api/service-requests/:id with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                            | Pending | Pending |
| NEG-P3-110 | GET /api/service-requests/:id with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                                    | Pending | Pending |
| NEG-P3-111 | GET /api/service-requests/:id with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                               | Pending | Pending |
| NEG-P3-112 | GET /api/service-requests/:id with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                                     | Pending | Pending |
| NEG-P3-113 | POST /api/service-requests with missing Authorization header. Expected HTTP 401 and a JSON error.                                                              | Pending | Pending |
| NEG-P3-114 | POST /api/service-requests with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                               | Pending | Pending |
| NEG-P3-115 | POST /api/service-requests with malformed JSON document. Expected HTTP 400 and a JSON error.                                                                   | Pending | Pending |
| NEG-P3-116 | POST /api/service-requests with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                                                      | Pending | Pending |
| NEG-P3-117 | POST /api/service-requests with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                                                 | Pending | Pending |
| NEG-P3-118 | POST /api/service-requests with number as the entire JSON body. Expected HTTP 400 and a JSON error.                                                            | Pending | Pending |
| NEG-P3-119 | POST /api/service-requests with goals omitted. Expected HTTP 400 or 422 and a JSON error.                                                                      | Pending | Pending |
| NEG-P3-120 | POST /api/service-requests with goals empty. Expected HTTP 400 or 422 and a JSON error.                                                                        | Pending | Pending |
| NEG-P3-121 | POST /api/service-requests with goals whitespace only. Expected HTTP 400 or 422 and a JSON error.                                                              | Pending | Pending |
| NEG-P3-122 | POST /api/service-requests with goals sent as a number. Expected HTTP 400 or 422 and a JSON error.                                                             | Pending | Pending |
| NEG-P3-123 | POST /api/service-requests with goals longer than 2000 characters. Expected HTTP 400 or 422 and a JSON error.                                                  | Pending | Pending |
| NEG-P3-124 | POST /api/service-requests with submissionKey malformed UUID. Expected HTTP 400 or 422 and a JSON error.                                                       | Pending | Pending |
| NEG-P3-125 | POST /api/client/service-requests/:id/cancel with missing Authorization header. Expected HTTP 401 and a JSON error.                                            | Pending | Pending |
| NEG-P3-126 | POST /api/client/service-requests/:id/cancel with malformed bearer credential. Expected HTTP 401 and a JSON error.                                             | Pending | Pending |
| NEG-P3-127 | POST /api/client/service-requests/:id/cancel with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                     | Pending | Pending |
| NEG-P3-128 | POST /api/client/service-requests/:id/cancel with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                | Pending | Pending |
| NEG-P3-129 | POST /api/client/service-requests/:id/cancel with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                      | Pending | Pending |
| NEG-P3-130 | GET /api/client/services with missing Authorization header. Expected HTTP 401 and a JSON error.                                                                | Pending | Pending |
| NEG-P3-131 | GET /api/client/services with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                                 | Pending | Pending |
| NEG-P3-132 | GET /api/client/services/:id with missing Authorization header. Expected HTTP 401 and a JSON error.                                                            | Pending | Pending |
| NEG-P3-133 | GET /api/client/services/:id with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                             | Pending | Pending |
| NEG-P3-134 | GET /api/client/services/:id with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                                     | Pending | Pending |
| NEG-P3-135 | GET /api/client/services/:id with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                                | Pending | Pending |
| NEG-P3-136 | GET /api/client/services/:id with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                                      | Pending | Pending |
| NEG-P3-137 | GET /api/client/services/:id/specialists with missing Authorization header. Expected HTTP 401 and a JSON error.                                                | Pending | Pending |
| NEG-P3-138 | GET /api/client/services/:id/specialists with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                 | Pending | Pending |
| NEG-P3-139 | GET /api/client/services/:id/specialists with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                         | Pending | Pending |
| NEG-P3-140 | GET /api/client/services/:id/specialists with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                    | Pending | Pending |
| NEG-P3-141 | GET /api/client/services/:id/specialists with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                          | Pending | Pending |
| NEG-P3-142 | POST /api/client/service-requests with missing Authorization header. Expected HTTP 401 and a JSON error.                                                       | Pending | Pending |
| NEG-P3-143 | POST /api/client/service-requests with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                        | Pending | Pending |
| NEG-P3-144 | POST /api/client/service-requests with malformed JSON document. Expected HTTP 400 and a JSON error.                                                            | Pending | Pending |
| NEG-P3-145 | POST /api/client/service-requests with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                                               | Pending | Pending |
| NEG-P3-146 | POST /api/client/service-requests with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                                          | Pending | Pending |
| NEG-P3-147 | POST /api/client/service-requests with number as the entire JSON body. Expected HTTP 400 and a JSON error.                                                     | Pending | Pending |
| NEG-P3-148 | POST /api/client/service-requests with goals omitted. Expected HTTP 400 or 422 and a JSON error.                                                               | Pending | Pending |
| NEG-P3-149 | POST /api/client/service-requests with goals empty. Expected HTTP 400 or 422 and a JSON error.                                                                 | Pending | Pending |
| NEG-P3-150 | POST /api/client/service-requests with goals whitespace only. Expected HTTP 400 or 422 and a JSON error.                                                       | Pending | Pending |
| NEG-P3-151 | POST /api/client/service-requests with goals sent as a number. Expected HTTP 400 or 422 and a JSON error.                                                      | Pending | Pending |
| NEG-P3-152 | POST /api/client/service-requests with goals longer than 2000 characters. Expected HTTP 400 or 422 and a JSON error.                                           | Pending | Pending |
| NEG-P3-153 | POST /api/client/service-requests with submissionKey malformed UUID. Expected HTTP 400 or 422 and a JSON error.                                                | Pending | Pending |
| NEG-P3-154 | GET /api/client/service-requests with missing Authorization header. Expected HTTP 401 and a JSON error.                                                        | Pending | Pending |
| NEG-P3-155 | GET /api/client/service-requests with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                         | Pending | Pending |
| NEG-P3-156 | GET /api/request-workflows/outstanding-actions with missing Authorization header. Expected HTTP 401 and a JSON error.                                          | Pending | Pending |
| NEG-P3-157 | GET /api/request-workflows/outstanding-actions with malformed bearer credential. Expected HTTP 401 and a JSON error.                                           | Pending | Pending |
| NEG-P3-158 | GET /api/request-workflows/outstanding-actions with page query set to 0. Expected HTTP 400 or 422 and a JSON error.                                            | Pending | Pending |
| NEG-P3-159 | GET /api/request-workflows/outstanding-actions with page query set to -1. Expected HTTP 400 or 422 and a JSON error.                                           | Pending | Pending |
| NEG-P3-160 | GET /api/request-workflows/outstanding-actions with page query set to 1.5. Expected HTTP 400 or 422 and a JSON error.                                          | Pending | Pending |
| NEG-P3-161 | GET /api/request-workflows/outstanding-actions with page query set to word. Expected HTTP 400 or 422 and a JSON error.                                         | Pending | Pending |
| NEG-P3-162 | GET /api/request-workflows/outstanding-actions with repeated page query producing an array. Expected HTTP 400 or 422 and a JSON error.                         | Pending | Pending |
| NEG-P3-163 | GET /api/request-workflows/billing with missing Authorization header. Expected HTTP 401 and a JSON error.                                                      | Pending | Pending |
| NEG-P3-164 | GET /api/request-workflows/billing with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                       | Pending | Pending |
| NEG-P3-165 | GET /api/request-workflows/billing/invoices with missing Authorization header. Expected HTTP 401 and a JSON error.                                             | Pending | Pending |
| NEG-P3-166 | GET /api/request-workflows/billing/invoices with malformed bearer credential. Expected HTTP 401 and a JSON error.                                              | Pending | Pending |
| NEG-P3-167 | GET /api/request-workflows/billing/invoices/:id with missing Authorization header. Expected HTTP 401 and a JSON error.                                         | Pending | Pending |
| NEG-P3-168 | GET /api/request-workflows/billing/invoices/:id with malformed bearer credential. Expected HTTP 401 and a JSON error.                                          | Pending | Pending |
| NEG-P3-169 | GET /api/request-workflows/billing/invoices/:id with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                  | Pending | Pending |
| NEG-P3-170 | GET /api/request-workflows/billing/invoices/:id with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.             | Pending | Pending |
| NEG-P3-171 | GET /api/request-workflows/billing/invoices/:id with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                   | Pending | Pending |
| NEG-P3-172 | GET /api/request-workflows/billing/invoices/:id/:format with missing Authorization header. Expected HTTP 401 and a JSON error.                                 | Pending | Pending |
| NEG-P3-173 | GET /api/request-workflows/billing/invoices/:id/:format with malformed bearer credential. Expected HTTP 401 and a JSON error.                                  | Pending | Pending |
| NEG-P3-174 | GET /api/request-workflows/billing/invoices/:id/:format with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.          | Pending | Pending |
| NEG-P3-175 | GET /api/request-workflows/billing/invoices/:id/:format with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.     | Pending | Pending |
| NEG-P3-176 | GET /api/request-workflows/billing/invoices/:id/:format with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.           | Pending | Pending |
| NEG-P3-177 | GET /api/request-workflows/billing/invoices/:id/:format with format path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.      | Pending | Pending |
| NEG-P3-178 | GET /api/request-workflows/billing/invoices/:id/:format with format path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error. | Pending | Pending |
| NEG-P3-179 | GET /api/request-workflows/billing/invoices/:id/:format with format path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.       | Pending | Pending |
| NEG-P3-180 | POST /api/request-workflows/billing/invoices/:id/checkout with missing Authorization header. Expected HTTP 401 and a JSON error.                               | Pending | Pending |
| NEG-P3-181 | POST /api/request-workflows/billing/invoices/:id/checkout with malformed bearer credential. Expected HTTP 401 and a JSON error.                                | Pending | Pending |
| NEG-P3-182 | POST /api/request-workflows/billing/invoices/:id/checkout with malformed JSON document. Expected HTTP 400 and a JSON error.                                    | Pending | Pending |
| NEG-P3-183 | POST /api/request-workflows/billing/invoices/:id/checkout with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                       | Pending | Pending |
| NEG-P3-184 | POST /api/request-workflows/billing/invoices/:id/checkout with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                  | Pending | Pending |
| NEG-P3-185 | POST /api/request-workflows/billing/invoices/:id/checkout with number as the entire JSON body. Expected HTTP 400 and a JSON error.                             | Pending | Pending |
| NEG-P3-186 | POST /api/request-workflows/billing/invoices/:id/checkout with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.        | Pending | Pending |
| NEG-P3-187 | POST /api/request-workflows/billing/invoices/:id/checkout with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.   | Pending | Pending |
| NEG-P3-188 | POST /api/request-workflows/billing/invoices/:id/checkout with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.         | Pending | Pending |
| NEG-P3-189 | GET /api/request-workflows/notifications with missing Authorization header. Expected HTTP 401 and a JSON error.                                                | Pending | Pending |
| NEG-P3-190 | GET /api/request-workflows/notifications with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                 | Pending | Pending |
| NEG-P3-191 | PATCH /api/request-workflows/notifications/read-all with missing Authorization header. Expected HTTP 401 and a JSON error.                                     | Pending | Pending |
| NEG-P3-192 | PATCH /api/request-workflows/notifications/read-all with malformed bearer credential. Expected HTTP 401 and a JSON error.                                      | Pending | Pending |
| NEG-P3-193 | PATCH /api/request-workflows/notifications/:id/read with missing Authorization header. Expected HTTP 401 and a JSON error.                                     | Pending | Pending |
| NEG-P3-194 | PATCH /api/request-workflows/notifications/:id/read with malformed bearer credential. Expected HTTP 401 and a JSON error.                                      | Pending | Pending |
| NEG-P3-195 | PATCH /api/request-workflows/notifications/:id/read with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.              | Pending | Pending |
| NEG-P3-196 | PATCH /api/request-workflows/notifications/:id/read with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.         | Pending | Pending |
| NEG-P3-197 | PATCH /api/request-workflows/notifications/:id/read with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.               | Pending | Pending |
| NEG-P3-198 | GET /api/request-workflows/approvals with missing Authorization header. Expected HTTP 401 and a JSON error.                                                    | Pending | Pending |
| NEG-P3-199 | GET /api/request-workflows/approvals with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                     | Pending | Pending |
| NEG-P3-200 | GET /api/request-workflows/:id with missing Authorization header. Expected HTTP 401 and a JSON error.                                                          | Pending | Pending |
| NEG-P3-201 | GET /api/request-workflows/:id with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                           | Pending | Pending |
| NEG-P3-202 | GET /api/request-workflows/:id with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                                   | Pending | Pending |
| NEG-P3-203 | GET /api/request-workflows/:id with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                              | Pending | Pending |
| NEG-P3-204 | GET /api/request-workflows/:id with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                                    | Pending | Pending |
| NEG-P3-205 | POST /api/request-workflows/:id/xendit/checkout with missing Authorization header. Expected HTTP 401 and a JSON error.                                         | Pending | Pending |
| NEG-P3-206 | POST /api/request-workflows/:id/xendit/checkout with malformed bearer credential. Expected HTTP 401 and a JSON error.                                          | Pending | Pending |
| NEG-P3-207 | POST /api/request-workflows/:id/xendit/checkout with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                  | Pending | Pending |
| NEG-P3-208 | POST /api/request-workflows/:id/xendit/checkout with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.             | Pending | Pending |
| NEG-P3-209 | POST /api/request-workflows/:id/xendit/checkout with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                   | Pending | Pending |
| NEG-P3-210 | POST /api/request-workflows/:id/xendit/check with missing Authorization header. Expected HTTP 401 and a JSON error.                                            | Pending | Pending |
| NEG-P3-211 | POST /api/request-workflows/:id/xendit/check with malformed bearer credential. Expected HTTP 401 and a JSON error.                                             | Pending | Pending |
| NEG-P3-212 | POST /api/request-workflows/:id/xendit/check with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                     | Pending | Pending |
| NEG-P3-213 | POST /api/request-workflows/:id/xendit/check with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                | Pending | Pending |
| NEG-P3-214 | POST /api/request-workflows/:id/xendit/check with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                      | Pending | Pending |
| NEG-P3-215 | POST /api/request-workflows/:id/actions with missing Authorization header. Expected HTTP 401 and a JSON error.                                                 | Pending | Pending |
| NEG-P3-216 | POST /api/request-workflows/:id/actions with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                  | Pending | Pending |
| NEG-P3-217 | POST /api/request-workflows/:id/actions with malformed JSON document. Expected HTTP 400 and a JSON error.                                                      | Pending | Pending |
| NEG-P3-218 | POST /api/request-workflows/:id/actions with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                                         | Pending | Pending |
| NEG-P3-219 | POST /api/request-workflows/:id/actions with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                                    | Pending | Pending |
| NEG-P3-220 | POST /api/request-workflows/:id/actions with number as the entire JSON body. Expected HTTP 400 and a JSON error.                                               | Pending | Pending |
| NEG-P3-221 | POST /api/request-workflows/:id/actions with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                          | Pending | Pending |
| NEG-P3-222 | POST /api/request-workflows/:id/actions with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                     | Pending | Pending |
| NEG-P3-223 | POST /api/request-workflows/:id/actions with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                           | Pending | Pending |
| NEG-P3-224 | POST /api/request-workflows/:id/files with missing Authorization header. Expected HTTP 401 and a JSON error.                                                   | Pending | Pending |
| NEG-P3-225 | POST /api/request-workflows/:id/files with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                    | Pending | Pending |
| NEG-P3-226 | POST /api/request-workflows/:id/files with malformed JSON document. Expected HTTP 400 and a JSON error.                                                        | Pending | Pending |
| NEG-P3-227 | POST /api/request-workflows/:id/files with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                                           | Pending | Pending |
| NEG-P3-228 | POST /api/request-workflows/:id/files with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                                      | Pending | Pending |
| NEG-P3-229 | POST /api/request-workflows/:id/files with number as the entire JSON body. Expected HTTP 400 and a JSON error.                                                 | Pending | Pending |
| NEG-P3-230 | POST /api/request-workflows/:id/files with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                            | Pending | Pending |
| NEG-P3-231 | POST /api/request-workflows/:id/files with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                       | Pending | Pending |
| NEG-P3-232 | POST /api/request-workflows/:id/files with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                             | Pending | Pending |
| NEG-P3-233 | POST /api/request-workflows/:id/files with mimeType unsupported. Expected HTTP 400 or 422 and a JSON error.                                                    | Pending | Pending |
| NEG-P3-234 | POST /api/request-workflows/:id/files with content invalid base64. Expected HTTP 400 or 422 and a JSON error.                                                  | Pending | Pending |
| NEG-P3-235 | POST /api/request-workflows/:id/files with name omitted. Expected HTTP 400 or 422 and a JSON error.                                                            | Pending | Pending |
| NEG-P3-236 | POST /api/request-workflows/:id/files with name empty. Expected HTTP 400 or 422 and a JSON error.                                                              | Pending | Pending |
| NEG-P3-237 | POST /api/request-workflows/:id/files with name whitespace only. Expected HTTP 400 or 422 and a JSON error.                                                    | Pending | Pending |
| NEG-P3-238 | POST /api/request-workflows/:id/files with name sent as a number. Expected HTTP 400 or 422 and a JSON error.                                                   | Pending | Pending |
| NEG-P3-239 | POST /api/request-workflows/:id/files with name longer than 160 characters. Expected HTTP 400 or 422 and a JSON error.                                         | Pending | Pending |
| NEG-P3-240 | POST /api/request-workflows/:id/files with name containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                                    | Pending | Pending |
| NEG-P3-241 | GET /api/request-workflows/:id/files/:fileId with missing Authorization header. Expected HTTP 401 and a JSON error.                                            | Pending | Pending |
| NEG-P3-242 | GET /api/request-workflows/:id/files/:fileId with malformed bearer credential. Expected HTTP 401 and a JSON error.                                             | Pending | Pending |
| NEG-P3-243 | GET /api/request-workflows/:id/files/:fileId with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                     | Pending | Pending |
| NEG-P3-244 | GET /api/request-workflows/:id/files/:fileId with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                | Pending | Pending |
| NEG-P3-245 | GET /api/request-workflows/:id/files/:fileId with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                      | Pending | Pending |
| NEG-P3-246 | GET /api/request-workflows/:id/files/:fileId with fileId path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                 | Pending | Pending |
| NEG-P3-247 | GET /api/request-workflows/:id/files/:fileId with fileId path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.            | Pending | Pending |
| NEG-P3-248 | GET /api/request-workflows/:id/files/:fileId with fileId path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                  | Pending | Pending |
| NEG-P3-249 | GET /api/request-inbox with missing Authorization header. Expected HTTP 401 and a JSON error.                                                                  | Pending | Pending |
| NEG-P3-250 | GET /api/request-inbox with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                                   | Pending | Pending |
| NEG-P3-251 | GET /api/request-inbox/overview with missing Authorization header. Expected HTTP 401 and a JSON error.                                                         | Pending | Pending |
| NEG-P3-252 | GET /api/request-inbox/overview with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                          | Pending | Pending |
| NEG-P3-253 | GET /api/request-inbox/:id with missing Authorization header. Expected HTTP 401 and a JSON error.                                                              | Pending | Pending |
| NEG-P3-254 | GET /api/request-inbox/:id with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                               | Pending | Pending |
| NEG-P3-255 | GET /api/request-inbox/:id with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                                       | Pending | Pending |
| NEG-P3-256 | GET /api/request-inbox/:id with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                                  | Pending | Pending |
| NEG-P3-257 | GET /api/request-inbox/:id with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                                        | Pending | Pending |
| NEG-P3-258 | POST /api/request-inbox/:id/accept with missing Authorization header. Expected HTTP 401 and a JSON error.                                                      | Pending | Pending |
| NEG-P3-259 | POST /api/request-inbox/:id/accept with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                       | Pending | Pending |
| NEG-P3-260 | POST /api/request-inbox/:id/accept with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                               | Pending | Pending |
| NEG-P3-261 | POST /api/request-inbox/:id/accept with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                          | Pending | Pending |
| NEG-P3-262 | POST /api/request-inbox/:id/accept with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                                | Pending | Pending |
| NEG-P3-263 | POST /api/request-inbox/:id/decline with missing Authorization header. Expected HTTP 401 and a JSON error.                                                     | Pending | Pending |
| NEG-P3-264 | POST /api/request-inbox/:id/decline with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                      | Pending | Pending |
| NEG-P3-265 | POST /api/request-inbox/:id/decline with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                              | Pending | Pending |
| NEG-P3-266 | POST /api/request-inbox/:id/decline with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                         | Pending | Pending |
| NEG-P3-267 | POST /api/request-inbox/:id/decline with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                               | Pending | Pending |
| NEG-P3-268 | DELETE /api/request-inbox/:id with missing Authorization header. Expected HTTP 401 and a JSON error.                                                           | Pending | Pending |
| NEG-P3-269 | DELETE /api/request-inbox/:id with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                            | Pending | Pending |
| NEG-P3-270 | DELETE /api/request-inbox/:id with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                                    | Pending | Pending |
| NEG-P3-271 | DELETE /api/request-inbox/:id with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                               | Pending | Pending |
| NEG-P3-272 | DELETE /api/request-inbox/:id with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                                     | Pending | Pending |
