package com.pharmasync.domain.pattern;

/**
 * Adapter Pattern: Hardware abstraction for barcode scanners and thermal receipt printers (FR3).
 */
public final class HardwareAdapters {

    private HardwareAdapters() {}

    public interface BarcodeScannerAdapter {
        String normalizeScan(String rawBarcode);
    }

    public interface ReceiptPrinterAdapter {
        void printReceipt(String receiptText);
    }
}
