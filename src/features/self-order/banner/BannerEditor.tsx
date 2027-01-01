import React from 'react';
import { BannerEditorProvider, useBannerEditor } from '@/features/self-order/banner/editor/BannerEditorContext';
import BannerEditorToolbar from '@/features/self-order/banner/editor/BannerEditorToolbar';
import { DesktopSidebar, MobileBottomSheet } from '@/features/self-order/banner/editor/BannerEditorSidebar';
import BannerEditorCanvas from '@/features/self-order/banner/editor/BannerEditorCanvas';
import PhotoCropModal from '@/features/inventory/components/PhotoCropModal';

function BannerEditorContent() {
  const { cropBgOpen, setCropBgOpen, cropBgFile, handleBgCropSuccess } = useBannerEditor();

  return (
    <div className="banner-editor-container fixed inset-0 z-50 flex flex-col bg-background text-foreground overflow-hidden font-sans">
      {/* TOP BAR / TOOLBAR */}
      <BannerEditorToolbar />

      {/* WORKSPACE */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* CANVAS PREVIEW AREA */}
        <BannerEditorCanvas />

        {/* SIDEBAR PANEL (DESKTOP) */}
        <DesktopSidebar />

        {/* MOBILE BOTTOM SHEET */}
        <MobileBottomSheet />
      </div>

      <PhotoCropModal
        open={cropBgOpen}
        onOpenChange={setCropBgOpen}
        file={cropBgFile}
        onCropped={handleBgCropSuccess}
        disableCompression={true}
        aspectRatio={21/9}
      />
    </div>
  );
}

export default function BannerEditor() {
  return (
    <BannerEditorProvider>
      <BannerEditorContent />
    </BannerEditorProvider>
  );
}
