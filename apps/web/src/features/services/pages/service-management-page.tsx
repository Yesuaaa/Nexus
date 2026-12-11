"use client"

import Link from "next/link"

import { useState } from "react"
import dynamic from "next/dynamic"
import { SidePanelLoading } from "@/components/ui/panel-loading"
import { sileo } from "@/lib/toast"
import { PlusIcon } from "@/components/layout/icons"
import { PageHeader, PageHeaderButton } from "@/components/layout/page-header"
import { contentClass } from "@/components/layout/styles"
import { Button } from "@/components/ui/button"
import {
  canUseAdminPage,
  hasPermission,
  Permissions,
} from "@/features/auth/model/permissions"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import {
  listDepartments,
  type Department,
} from "@/features/departments/api/departments-api"
import { useAsyncResource } from "@/lib/use-async-resource"
import { cn } from "@/lib/utils"
import {
  changeServiceStatus,
  deleteService,
  listServices,
  type Service,
} from "../api/services-api"
import { DeleteServiceDialog } from "../components/delete-service-dialog"
import { ServiceStatusDialog } from "../components/service-status-dialog"
import { ServiceTable } from "../components/service-table"
import { errorMessage } from "@/lib/error-message"

const ServiceFormDialog = dynamic(
  () =>
    import("../components/service-form-dialog").then(
      (module) => module.ServiceFormDialog,
    ),
  { loading: () => <SidePanelLoading /> },
)
const ServiceDetailsDialog = dynamic(
  () =>
    import("../components/service-details-dialog").then(
      (module) => module.ServiceDetailsDialog,
    ),
  { loading: () => <SidePanelLoading /> },
)
type Catalog = {
  services: Service[]
  departments: Department[]
}

const emptyCatalog: Catalog = {
  services: [],
  departments: [],
}

async function loadCatalog(signal: AbortSignal): Promise<Catalog> {
  const [services, departments] = await Promise.all([
    listServices(signal),
    listDepartments(),
  ])
  return { services, departments }
}

export function ServiceManagementPage() {
  const actor = usePortalAccount()
  const canManage =
    hasPermission(actor, Permissions.SERVICES_MANAGE) &&
    canUseAdminPage(actor, "services", "edit")
  const canDelete =
    hasPermission(actor, Permissions.SERVICES_MANAGE) &&
    canUseAdminPage(actor, "services", "delete")
  const canCreate = hasPermission(actor, Permissions.SERVICES_CREATE)
  const catalog = useAsyncResource(loadCatalog, [], {
    fallbackError: "Couldn't load services. Please try again.",
  })
  const { loading, error, setData } = catalog
  const { services, departments } = catalog.data ?? emptyCatalog
  const [formTarget, setFormTarget] = useState<Service | "create" | null>(null)
  const [detailsTarget, setDetailsTarget] = useState<Service | null>(null)
  const [statusTarget, setStatusTarget] = useState<Service | null>(null)
  const [statusSaving, setStatusSaving] = useState(false)
  const [statusError, setStatusError] = useState("")
  const [deleteTarget, setDeleteTarget] = useState<Service | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState("")
  function setServices(update: (current: Service[]) => Service[]) {
    setData((current) => {
      const value = current ?? emptyCatalog
      return { ...value, services: update(value.services) }
    })
  }
  function saveInList(saved: Service) {
    setServices((current) => {
      const exists = current.some((service) => service.id === saved.id)
      return exists
        ? current.map((service) => (service.id === saved.id ? saved : service))
        : [saved, ...current]
    })
    const edited = formTarget !== "create"
    setFormTarget(null)
    sileo.success({
      title: edited ? "Service updated" : "Service created",
      description: `${saved.name} was saved successfully.`,
    })
  }

  async function saveStatus() {
    if (!statusTarget || statusSaving || !canManage) return
    setStatusSaving(true)
    setStatusError("")
    const nextStatus = !statusTarget.isActive
    try {
      const updated = await changeServiceStatus(statusTarget.id, nextStatus)
      setServices((current) =>
        current.map((service) =>
          service.id === updated.id ? updated : service,
        ),
      )
      setStatusTarget(null)
      sileo.success({
        title: nextStatus ? "Service activated" : "Service deactivated",
        description: nextStatus
          ? `${updated.name} is available for new client requests.`
          : `${updated.name} is no longer available for new client requests.`,
      })
    } catch (caught) {
      setStatusError(
        errorMessage(
          caught,
          "Couldn't update the service status. Please try again.",
        ),
      )
    } finally {
      setStatusSaving(false)
    }
  }

  async function removeService() {
    if (!deleteTarget || deleteTarget.isActive || deleting || !canDelete) return
    setDeleting(true)
    setDeleteError("")
    try {
      await deleteService(deleteTarget.id)
      setServices((current) =>
        current.filter((service) => service.id !== deleteTarget.id),
      )
      const deletedName = deleteTarget.name
      setDeleteTarget(null)
      sileo.success({
        title: "Service deleted",
        description: `${deletedName} was permanently deleted.`,
      })
    } catch (caught) {
      setDeleteError(
        errorMessage(caught, "Couldn't delete the service. Please try again."),
      )
    } finally {
      setDeleting(false)
    }
  }

  return (
    <main
      className={cn(contentClass, "p-[clamp(16px,2.1vw,32px)]")}
      aria-label="Service management"
    >
      <PageHeader
        mobileActions="stack"
        headingId="service-management-heading"
        title="Service Management"
        description="Create and manage company services and assign responsible departments."
        actions={
          <>
            {hasPermission(actor, Permissions.SERVICE_INQUIRIES_READ) && (
              <Button asChild variant="brandOutline" size="header">
                <Link href="/service-inquiries">Guest Inquiries</Link>
              </Button>
            )}
            {canCreate && (
              <PageHeaderButton
                type="button"
                onClick={() => setFormTarget("create")}
              >
                <PlusIcon width="14" height="14" /> Create Service
              </PageHeaderButton>
            )}
          </>
        }
      />

      <section
        className="mt-[18px] min-w-0 max-[560px]:mt-[14px]"
        aria-label="Services"
      >
        <ServiceTable
          services={services}
          departments={departments}
          loading={loading}
          initialLoading={loading && !catalog.data}
          error={error}
          canManage={canManage}
          canDelete={canDelete}
          onView={setDetailsTarget}
          onEdit={setFormTarget}
          onStatus={(service) => {
            setStatusError("")
            setStatusTarget(service)
          }}
          onDelete={(service) => {
            if (service.isActive) return
            setDeleteError("")
            setDeleteTarget(service)
          }}
          onRetry={catalog.retry}
        />
      </section>

      {formTarget && (formTarget === "create" ? canCreate : canManage) && (
        <ServiceFormDialog
          service={formTarget === "create" ? null : formTarget}
          departments={departments}
          onClose={() => setFormTarget(null)}
          onSaved={saveInList}
          onReloaded={(latest) =>
            setServices((current) =>
              current.map((service) =>
                service.id === latest.id ? latest : service,
              ),
            )
          }
        />
      )}
      {detailsTarget && (
        <ServiceDetailsDialog
          service={detailsTarget}
          onClose={() => setDetailsTarget(null)}
          onEdit={canManage ? setFormTarget : undefined}
        />
      )}
      {statusTarget && (
        <ServiceStatusDialog
          service={statusTarget}
          saving={statusSaving}
          error={statusError}
          onClose={() => {
            if (!statusSaving) setStatusTarget(null)
          }}
          onConfirm={() => void saveStatus()}
        />
      )}
      {deleteTarget && (
        <DeleteServiceDialog
          service={deleteTarget}
          deleting={deleting}
          error={deleteError}
          onClose={() => {
            if (!deleting) setDeleteTarget(null)
          }}
          onConfirm={() => void removeService()}
        />
      )}
    </main>
  )
}
