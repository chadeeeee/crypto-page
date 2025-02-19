"use client"

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"

interface WarningDialogProps {
  isOpen: boolean
  onClose: () => void
  title: string
  message: string
}

export function WarningDialog({ isOpen, onClose, title, message }: WarningDialogProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="text-center">{title}</DialogTitle>
        </DialogHeader>
        <div className="text-center text-gray-600 mt-2">{message}</div>
      </DialogContent>
    </Dialog>
  )
}

