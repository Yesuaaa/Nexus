| ID         | Problem                                                                                                                                                  | Result  | Fix     |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ------- |
| NEG-P8-001 | GET /api/public/projects with repeated placement filter producing an array. Expected HTTP 400 or 422 and a JSON error.                                   | Pending | Pending |
| NEG-P8-002 | GET /api/public/projects/:slug with slug path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                           | Pending | Pending |
| NEG-P8-003 | GET /api/public/projects/:slug with slug path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                      | Pending | Pending |
| NEG-P8-004 | GET /api/public/projects/:slug with slug path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                            | Pending | Pending |
| NEG-P8-005 | GET /api/project-showcase with missing Authorization header. Expected HTTP 401 and a JSON error.                                                         | Pending | Pending |
| NEG-P8-006 | GET /api/project-showcase with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                          | Pending | Pending |
| NEG-P8-007 | POST /api/project-showcase/reorder with missing Authorization header. Expected HTTP 401 and a JSON error.                                                | Pending | Pending |
| NEG-P8-008 | POST /api/project-showcase/reorder with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                 | Pending | Pending |
| NEG-P8-009 | POST /api/project-showcase/reorder with malformed JSON document. Expected HTTP 400 and a JSON error.                                                     | Pending | Pending |
| NEG-P8-010 | POST /api/project-showcase/reorder with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                                        | Pending | Pending |
| NEG-P8-011 | POST /api/project-showcase/reorder with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                                   | Pending | Pending |
| NEG-P8-012 | POST /api/project-showcase/reorder with number as the entire JSON body. Expected HTTP 400 and a JSON error.                                              | Pending | Pending |
| NEG-P8-013 | POST /api/project-showcase/reorder with projects omitted. Expected HTTP 400 or 422 and a JSON error.                                                     | Pending | Pending |
| NEG-P8-014 | POST /api/project-showcase/reorder with projects sent as text. Expected HTTP 400 or 422 and a JSON error.                                                | Pending | Pending |
| NEG-P8-015 | POST /api/project-showcase/reorder with projects sent as an object. Expected HTTP 400 or 422 and a JSON error.                                           | Pending | Pending |
| NEG-P8-016 | POST /api/project-showcase/:id/archive with missing Authorization header. Expected HTTP 401 and a JSON error.                                            | Pending | Pending |
| NEG-P8-017 | POST /api/project-showcase/:id/archive with malformed bearer credential. Expected HTTP 401 and a JSON error.                                             | Pending | Pending |
| NEG-P8-018 | POST /api/project-showcase/:id/archive with malformed JSON document. Expected HTTP 400 and a JSON error.                                                 | Pending | Pending |
| NEG-P8-019 | POST /api/project-showcase/:id/archive with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                                    | Pending | Pending |
| NEG-P8-020 | POST /api/project-showcase/:id/archive with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                               | Pending | Pending |
| NEG-P8-021 | POST /api/project-showcase/:id/archive with number as the entire JSON body. Expected HTTP 400 and a JSON error.                                          | Pending | Pending |
| NEG-P8-022 | POST /api/project-showcase/:id/archive with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                     | Pending | Pending |
| NEG-P8-023 | POST /api/project-showcase/:id/archive with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                | Pending | Pending |
| NEG-P8-024 | POST /api/project-showcase/:id/archive with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                      | Pending | Pending |
| NEG-P8-025 | POST /api/project-showcase/:id/archive with version omitted. Expected HTTP 400 or 422 and a JSON error.                                                  | Pending | Pending |
| NEG-P8-026 | POST /api/project-showcase/:id/archive with version negative. Expected HTTP 400 or 422 and a JSON error.                                                 | Pending | Pending |
| NEG-P8-027 | POST /api/project-showcase/:id/archive with version fractional. Expected HTTP 400 or 422 and a JSON error.                                               | Pending | Pending |
| NEG-P8-028 | POST /api/project-showcase/:id/archive with version sent as text. Expected HTTP 400 or 422 and a JSON error.                                             | Pending | Pending |
| NEG-P8-029 | POST /api/project-showcase/:id/restore with missing Authorization header. Expected HTTP 401 and a JSON error.                                            | Pending | Pending |
| NEG-P8-030 | POST /api/project-showcase/:id/restore with malformed bearer credential. Expected HTTP 401 and a JSON error.                                             | Pending | Pending |
| NEG-P8-031 | POST /api/project-showcase/:id/restore with malformed JSON document. Expected HTTP 400 and a JSON error.                                                 | Pending | Pending |
| NEG-P8-032 | POST /api/project-showcase/:id/restore with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                                    | Pending | Pending |
| NEG-P8-033 | POST /api/project-showcase/:id/restore with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                               | Pending | Pending |
| NEG-P8-034 | POST /api/project-showcase/:id/restore with number as the entire JSON body. Expected HTTP 400 and a JSON error.                                          | Pending | Pending |
| NEG-P8-035 | POST /api/project-showcase/:id/restore with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                     | Pending | Pending |
| NEG-P8-036 | POST /api/project-showcase/:id/restore with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                | Pending | Pending |
| NEG-P8-037 | POST /api/project-showcase/:id/restore with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                      | Pending | Pending |
| NEG-P8-038 | POST /api/project-showcase/:id/restore with version omitted. Expected HTTP 400 or 422 and a JSON error.                                                  | Pending | Pending |
| NEG-P8-039 | POST /api/project-showcase/:id/restore with version negative. Expected HTTP 400 or 422 and a JSON error.                                                 | Pending | Pending |
| NEG-P8-040 | POST /api/project-showcase/:id/restore with version fractional. Expected HTTP 400 or 422 and a JSON error.                                               | Pending | Pending |
| NEG-P8-041 | POST /api/project-showcase/:id/restore with version sent as text. Expected HTTP 400 or 422 and a JSON error.                                             | Pending | Pending |
| NEG-P8-042 | DELETE /api/project-showcase/:id with missing Authorization header. Expected HTTP 401 and a JSON error.                                                  | Pending | Pending |
| NEG-P8-043 | DELETE /api/project-showcase/:id with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                   | Pending | Pending |
| NEG-P8-044 | DELETE /api/project-showcase/:id with malformed JSON document. Expected HTTP 400 and a JSON error.                                                       | Pending | Pending |
| NEG-P8-045 | DELETE /api/project-showcase/:id with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                                          | Pending | Pending |
| NEG-P8-046 | DELETE /api/project-showcase/:id with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                                     | Pending | Pending |
| NEG-P8-047 | DELETE /api/project-showcase/:id with number as the entire JSON body. Expected HTTP 400 and a JSON error.                                                | Pending | Pending |
| NEG-P8-048 | DELETE /api/project-showcase/:id with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                           | Pending | Pending |
| NEG-P8-049 | DELETE /api/project-showcase/:id with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                      | Pending | Pending |
| NEG-P8-050 | DELETE /api/project-showcase/:id with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                            | Pending | Pending |
| NEG-P8-051 | POST /api/project-showcase with missing Authorization header. Expected HTTP 401 and a JSON error.                                                        | Pending | Pending |
| NEG-P8-052 | POST /api/project-showcase with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                         | Pending | Pending |
| NEG-P8-053 | POST /api/project-showcase with malformed JSON document. Expected HTTP 400 and a JSON error.                                                             | Pending | Pending |
| NEG-P8-054 | POST /api/project-showcase with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                                                | Pending | Pending |
| NEG-P8-055 | POST /api/project-showcase with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                                           | Pending | Pending |
| NEG-P8-056 | POST /api/project-showcase with number as the entire JSON body. Expected HTTP 400 and a JSON error.                                                      | Pending | Pending |
| NEG-P8-057 | PATCH /api/project-showcase/:id with missing Authorization header. Expected HTTP 401 and a JSON error.                                                   | Pending | Pending |
| NEG-P8-058 | PATCH /api/project-showcase/:id with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                    | Pending | Pending |
| NEG-P8-059 | PATCH /api/project-showcase/:id with malformed JSON document. Expected HTTP 400 and a JSON error.                                                        | Pending | Pending |
| NEG-P8-060 | PATCH /api/project-showcase/:id with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                                           | Pending | Pending |
| NEG-P8-061 | PATCH /api/project-showcase/:id with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                                      | Pending | Pending |
| NEG-P8-062 | PATCH /api/project-showcase/:id with number as the entire JSON body. Expected HTTP 400 and a JSON error.                                                 | Pending | Pending |
| NEG-P8-063 | PATCH /api/project-showcase/:id with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                            | Pending | Pending |
| NEG-P8-064 | PATCH /api/project-showcase/:id with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                       | Pending | Pending |
| NEG-P8-065 | PATCH /api/project-showcase/:id with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                             | Pending | Pending |
| NEG-P8-066 | GET /api/service-operation-logs with missing Authorization header. Expected HTTP 401 and a JSON error.                                                   | Pending | Pending |
| NEG-P8-067 | GET /api/service-operation-logs with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                    | Pending | Pending |
| NEG-P8-068 | GET /api/project-management-logs with missing Authorization header. Expected HTTP 401 and a JSON error.                                                  | Pending | Pending |
| NEG-P8-069 | GET /api/project-management-logs with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                   | Pending | Pending |
| NEG-P8-070 | GET /api/people-hr-logs with missing Authorization header. Expected HTTP 401 and a JSON error.                                                           | Pending | Pending |
| NEG-P8-071 | GET /api/people-hr-logs with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                            | Pending | Pending |
| NEG-P8-072 | GET /api/workforce-compliance-logs with missing Authorization header. Expected HTTP 401 and a JSON error.                                                | Pending | Pending |
| NEG-P8-073 | GET /api/workforce-compliance-logs with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                 | Pending | Pending |
| NEG-P8-074 | GET /api/auth/settings with missing Authorization header. Expected HTTP 401 and a JSON error.                                                            | Pending | Pending |
| NEG-P8-075 | GET /api/auth/settings with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                             | Pending | Pending |
| NEG-P8-076 | PATCH /api/auth/settings with missing Authorization header. Expected HTTP 401 and a JSON error.                                                          | Pending | Pending |
| NEG-P8-077 | PATCH /api/auth/settings with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                           | Pending | Pending |
| NEG-P8-078 | PATCH /api/auth/settings with malformed JSON document. Expected HTTP 400 and a JSON error.                                                               | Pending | Pending |
| NEG-P8-079 | PATCH /api/auth/settings with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                                                  | Pending | Pending |
| NEG-P8-080 | PATCH /api/auth/settings with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                                             | Pending | Pending |
| NEG-P8-081 | PATCH /api/auth/settings with number as the entire JSON body. Expected HTTP 400 and a JSON error.                                                        | Pending | Pending |
| NEG-P8-082 | PATCH /api/auth/settings with appearance empty. Expected HTTP 400 or 422 and a JSON error.                                                               | Pending | Pending |
| NEG-P8-083 | PATCH /api/auth/settings with appearance whitespace only. Expected HTTP 400 or 422 and a JSON error.                                                     | Pending | Pending |
| NEG-P8-084 | PATCH /api/auth/settings with appearance sent as an object. Expected HTTP 400 or 422 and a JSON error.                                                   | Pending | Pending |
| NEG-P8-085 | PATCH /api/auth/settings with appearance containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                                     | Pending | Pending |
| NEG-P8-086 | POST /api/auth/profile/images with missing Authorization header. Expected HTTP 401 and a JSON error.                                                     | Pending | Pending |
| NEG-P8-087 | POST /api/auth/profile/images with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                      | Pending | Pending |
| NEG-P8-088 | POST /api/auth/profile/images with malformed JSON document. Expected HTTP 400 and a JSON error.                                                          | Pending | Pending |
| NEG-P8-089 | POST /api/auth/profile/images with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                                             | Pending | Pending |
| NEG-P8-090 | POST /api/auth/profile/images with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                                        | Pending | Pending |
| NEG-P8-091 | POST /api/auth/profile/images with number as the entire JSON body. Expected HTTP 400 and a JSON error.                                                   | Pending | Pending |
| NEG-P8-092 | POST /api/auth/profile/images with dataUrl sent as a number. Expected HTTP 400 or 422 and a JSON error.                                                  | Pending | Pending |
| NEG-P8-093 | POST /api/auth/profile/images with dataUrl unsupported file type. Expected HTTP 400 or 422 and a JSON error.                                             | Pending | Pending |
| NEG-P8-094 | POST /api/auth/profile/images with dataUrl invalid image encoding. Expected HTTP 400 or 422 and a JSON error.                                            | Pending | Pending |
| NEG-P8-095 | GET /api/auth/profile with missing Authorization header. Expected HTTP 401 and a JSON error.                                                             | Pending | Pending |
| NEG-P8-096 | GET /api/auth/profile with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                              | Pending | Pending |
| NEG-P8-097 | PATCH /api/auth/profile with missing Authorization header. Expected HTTP 401 and a JSON error.                                                           | Pending | Pending |
| NEG-P8-098 | PATCH /api/auth/profile with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                            | Pending | Pending |
| NEG-P8-099 | PATCH /api/auth/profile with malformed JSON document. Expected HTTP 400 and a JSON error.                                                                | Pending | Pending |
| NEG-P8-100 | PATCH /api/auth/profile with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                                                   | Pending | Pending |
| NEG-P8-101 | PATCH /api/auth/profile with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                                              | Pending | Pending |
| NEG-P8-102 | PATCH /api/auth/profile with number as the entire JSON body. Expected HTTP 400 and a JSON error.                                                         | Pending | Pending |
| NEG-P8-103 | PATCH /api/auth/profile with about sent as an object. Expected HTTP 400 or 422 and a JSON error.                                                         | Pending | Pending |
| NEG-P8-104 | PATCH /api/auth/profile with about longer than 2000 characters. Expected HTTP 400 or 422 and a JSON error.                                               | Pending | Pending |
| NEG-P8-105 | PUT /api/auth/profile/specialist with missing Authorization header. Expected HTTP 401 and a JSON error.                                                  | Pending | Pending |
| NEG-P8-106 | PUT /api/auth/profile/specialist with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                   | Pending | Pending |
| NEG-P8-107 | PUT /api/auth/profile/specialist with malformed JSON document. Expected HTTP 400 and a JSON error.                                                       | Pending | Pending |
| NEG-P8-108 | PUT /api/auth/profile/specialist with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                                          | Pending | Pending |
| NEG-P8-109 | PUT /api/auth/profile/specialist with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                                     | Pending | Pending |
| NEG-P8-110 | PUT /api/auth/profile/specialist with number as the entire JSON body. Expected HTTP 400 and a JSON error.                                                | Pending | Pending |
| NEG-P8-111 | GET /api/users/logs with missing Authorization header. Expected HTTP 401 and a JSON error.                                                               | Pending | Pending |
| NEG-P8-112 | GET /api/users/logs with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                                | Pending | Pending |
| NEG-P8-113 | GET /api/modules with missing Authorization header. Expected HTTP 401 and a JSON error.                                                                  | Pending | Pending |
| NEG-P8-114 | GET /api/modules with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                                   | Pending | Pending |
| NEG-P8-115 | GET /api/modules/:id with missing Authorization header. Expected HTTP 401 and a JSON error.                                                              | Pending | Pending |
| NEG-P8-116 | GET /api/modules/:id with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                               | Pending | Pending |
| NEG-P8-117 | GET /api/modules/:id with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                                       | Pending | Pending |
| NEG-P8-118 | GET /api/modules/:id with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                                  | Pending | Pending |
| NEG-P8-119 | GET /api/modules/:id with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                                        | Pending | Pending |
| NEG-P8-120 | GET /api/administrative-projects with missing Authorization header. Expected HTTP 401 and a JSON error.                                                  | Pending | Pending |
| NEG-P8-121 | GET /api/administrative-projects with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                   | Pending | Pending |
| NEG-P8-122 | GET /api/administrative-projects/:id with missing Authorization header. Expected HTTP 401 and a JSON error.                                              | Pending | Pending |
| NEG-P8-123 | GET /api/administrative-projects/:id with malformed bearer credential. Expected HTTP 401 and a JSON error.                                               | Pending | Pending |
| NEG-P8-124 | GET /api/administrative-projects/:id with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                       | Pending | Pending |
| NEG-P8-125 | GET /api/administrative-projects/:id with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                  | Pending | Pending |
| NEG-P8-126 | GET /api/administrative-projects/:id with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                        | Pending | Pending |
| NEG-P8-127 | PATCH /api/administrative-projects/:id/workspace-name with missing Authorization header. Expected HTTP 401 and a JSON error.                             | Pending | Pending |
| NEG-P8-128 | PATCH /api/administrative-projects/:id/workspace-name with malformed bearer credential. Expected HTTP 401 and a JSON error.                              | Pending | Pending |
| NEG-P8-129 | PATCH /api/administrative-projects/:id/workspace-name with malformed JSON document. Expected HTTP 400 and a JSON error.                                  | Pending | Pending |
| NEG-P8-130 | PATCH /api/administrative-projects/:id/workspace-name with empty string as the entire JSON body. Expected HTTP 400 and a JSON error.                     | Pending | Pending |
| NEG-P8-131 | PATCH /api/administrative-projects/:id/workspace-name with whitespace string as the entire JSON body. Expected HTTP 400 and a JSON error.                | Pending | Pending |
| NEG-P8-132 | PATCH /api/administrative-projects/:id/workspace-name with number as the entire JSON body. Expected HTTP 400 and a JSON error.                           | Pending | Pending |
| NEG-P8-133 | PATCH /api/administrative-projects/:id/workspace-name with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.      | Pending | Pending |
| NEG-P8-134 | PATCH /api/administrative-projects/:id/workspace-name with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error. | Pending | Pending |
| NEG-P8-135 | PATCH /api/administrative-projects/:id/workspace-name with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.       | Pending | Pending |
| NEG-P8-136 | PATCH /api/administrative-projects/:id/workspace-name with name empty. Expected HTTP 400 or 422 and a JSON error.                                        | Pending | Pending |
| NEG-P8-137 | PATCH /api/administrative-projects/:id/workspace-name with name whitespace only. Expected HTTP 400 or 422 and a JSON error.                              | Pending | Pending |
| NEG-P8-138 | PATCH /api/administrative-projects/:id/workspace-name with name sent as an object. Expected HTTP 400 or 422 and a JSON error.                            | Pending | Pending |
| NEG-P8-139 | GET /api/administrative-requests with missing Authorization header. Expected HTTP 401 and a JSON error.                                                  | Pending | Pending |
| NEG-P8-140 | GET /api/administrative-requests with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                   | Pending | Pending |
| NEG-P8-141 | GET /api/administrative-requests/:id with missing Authorization header. Expected HTTP 401 and a JSON error.                                              | Pending | Pending |
| NEG-P8-142 | GET /api/administrative-requests/:id with malformed bearer credential. Expected HTTP 401 and a JSON error.                                               | Pending | Pending |
| NEG-P8-143 | GET /api/administrative-requests/:id with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.                       | Pending | Pending |
| NEG-P8-144 | GET /api/administrative-requests/:id with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.                  | Pending | Pending |
| NEG-P8-145 | GET /api/administrative-requests/:id with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.                        | Pending | Pending |
| NEG-P8-146 | GET /api/administrative-workload with missing Authorization header. Expected HTTP 401 and a JSON error.                                                  | Pending | Pending |
| NEG-P8-147 | GET /api/administrative-workload with malformed bearer credential. Expected HTTP 401 and a JSON error.                                                   | Pending | Pending |
| NEG-P8-148 | GET /api/administrative-conversations with missing Authorization header. Expected HTTP 401 and a JSON error.                                             | Pending | Pending |
| NEG-P8-149 | GET /api/administrative-conversations with malformed bearer credential. Expected HTTP 401 and a JSON error.                                              | Pending | Pending |
| NEG-P8-150 | GET /api/administrative-conversations with page query set to 0. Expected HTTP 400 or 422 and a JSON error.                                               | Pending | Pending |
| NEG-P8-151 | GET /api/administrative-conversations with page query set to -1. Expected HTTP 400 or 422 and a JSON error.                                              | Pending | Pending |
| NEG-P8-152 | GET /api/administrative-conversations with page query set to 1.5. Expected HTTP 400 or 422 and a JSON error.                                             | Pending | Pending |
| NEG-P8-153 | GET /api/administrative-conversations with page query set to word. Expected HTTP 400 or 422 and a JSON error.                                            | Pending | Pending |
| NEG-P8-154 | GET /api/administrative-conversations with repeated page query producing an array. Expected HTTP 400 or 422 and a JSON error.                            | Pending | Pending |
| NEG-P8-155 | GET /api/administrative-conversations/:kind/:id with missing Authorization header. Expected HTTP 401 and a JSON error.                                   | Pending | Pending |
| NEG-P8-156 | GET /api/administrative-conversations/:kind/:id with malformed bearer credential. Expected HTTP 401 and a JSON error.                                    | Pending | Pending |
| NEG-P8-157 | GET /api/administrative-conversations/:kind/:id with kind path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.          | Pending | Pending |
| NEG-P8-158 | GET /api/administrative-conversations/:kind/:id with kind path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.     | Pending | Pending |
| NEG-P8-159 | GET /api/administrative-conversations/:kind/:id with kind path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.           | Pending | Pending |
| NEG-P8-160 | GET /api/administrative-conversations/:kind/:id with id path parameter containing whitespace-only. Expected HTTP 400 or 422 and a JSON error.            | Pending | Pending |
| NEG-P8-161 | GET /api/administrative-conversations/:kind/:id with id path parameter containing reserved punctuation. Expected HTTP 400 or 422 and a JSON error.       | Pending | Pending |
| NEG-P8-162 | GET /api/administrative-conversations/:kind/:id with id path parameter containing overlong value. Expected HTTP 400 or 422 and a JSON error.             | Pending | Pending |
| NEG-P8-163 | GET /api/administrative-conversations/:kind/:id with page query set to 0. Expected HTTP 400 or 422 and a JSON error.                                     | Pending | Pending |
| NEG-P8-164 | GET /api/administrative-conversations/:kind/:id with page query set to -1. Expected HTTP 400 or 422 and a JSON error.                                    | Pending | Pending |
| NEG-P8-165 | GET /api/administrative-conversations/:kind/:id with page query set to 1.5. Expected HTTP 400 or 422 and a JSON error.                                   | Pending | Pending |
| NEG-P8-166 | GET /api/administrative-conversations/:kind/:id with page query set to word. Expected HTTP 400 or 422 and a JSON error.                                  | Pending | Pending |
| NEG-P8-167 | GET /api/administrative-conversations/:kind/:id with repeated page query producing an array. Expected HTTP 400 or 422 and a JSON error.                  | Pending | Pending |
