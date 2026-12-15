import type { Permission } from "./permissions"
import type { Role } from "./roles"
import type { DepartmentColor } from "@/features/departments/model/department-color"

export type AuthMode = "login" | "register"

export type AuthPortal = "client" | "workforce"

export type AuthLanguage = "en" | "fil"

export type Account = {
  id: string
  email: string
  fullName: string | null
  imageUrl?: string | null
  contactNumber: string | null
  role: Role
  isActive: boolean
  accountDeletedAt?: string | null
  position?: string | null
  departmentId?: string | null
  department?: {
    id: string
    name: string
    code: string | null
    color: DepartmentColor
  } | null
  teamId?: string | null
  headOf?: { id: string; name: string } | null
  team?: { id: string; name: string } | null
  permissions: Permission[]
  adminPageAccess?: string[]
  createdAt: string
}

export type RegistrationData = {
  fullName: string
  contactNumber?: string
  email: string
  password: string
}
