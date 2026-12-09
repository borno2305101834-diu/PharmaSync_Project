package com.pharmasync.headoffice.entity;

import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;

@Entity
@Table(name = "medicines")
public class MedicineEntity {
    @Id
    private String id;
    private String barcode;
    private String genericName;
    private String brandName;
    private String strength;
    private String form;
    private int stripsPerBox;
    private int tabletsPerStrip;
    private boolean prescriptionOnly;
    private int supplierLeadTimeDays;
    private int safetyStockTablets;

    @ElementCollection(fetch = FetchType.EAGER)
    private Map<String, BigDecimal> regionalPrices = new HashMap<>();

    protected MedicineEntity() {}

    public MedicineEntity(
        String id,
        String barcode,
        String genericName,
        String brandName,
        String strength,
        String form,
        int stripsPerBox,
        int tabletsPerStrip,
        boolean prescriptionOnly,
        int supplierLeadTimeDays,
        int safetyStockTablets,
        Map<String, BigDecimal> regionalPrices
    ) {
        this.id = id;
        this.barcode = barcode;
        this.genericName = genericName;
        this.brandName = brandName;
        this.strength = strength;
        this.form = form;
        this.stripsPerBox = stripsPerBox;
        this.tabletsPerStrip = tabletsPerStrip;
        this.prescriptionOnly = prescriptionOnly;
        this.supplierLeadTimeDays = supplierLeadTimeDays;
        this.safetyStockTablets = safetyStockTablets;
        this.regionalPrices = new HashMap<>(regionalPrices);
    }

    public String getId() { return id; }
    public String getBarcode() { return barcode; }
    public String getGenericName() { return genericName; }
    public String getBrandName() { return brandName; }
    public String getStrength() { return strength; }
    public String getForm() { return form; }
    public int getStripsPerBox() { return stripsPerBox; }
    public int getTabletsPerStrip() { return tabletsPerStrip; }
    public boolean isPrescriptionOnly() { return prescriptionOnly; }
    public int getSupplierLeadTimeDays() { return supplierLeadTimeDays; }
    public int getSafetyStockTablets() { return safetyStockTablets; }
    public Map<String, BigDecimal> getRegionalPrices() { return regionalPrices; }
}
