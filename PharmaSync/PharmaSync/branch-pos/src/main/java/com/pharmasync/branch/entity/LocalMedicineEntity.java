package com.pharmasync.branch.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;

@Entity
@Table(name = "local_medicines")
public class LocalMedicineEntity {
    @Id
    private String id;
    private String barcode;
    private String genericName;
    private String brandName;
    private String strength;
    private int stripsPerBox;
    private int tabletsPerStrip;
    private boolean prescriptionOnly;
    private BigDecimal localPricePerTablet;

    protected LocalMedicineEntity() {}

    public LocalMedicineEntity(
        String id,
        String barcode,
        String genericName,
        String brandName,
        String strength,
        int stripsPerBox,
        int tabletsPerStrip,
        boolean prescriptionOnly,
        BigDecimal localPricePerTablet
    ) {
        this.id = id;
        this.barcode = barcode;
        this.genericName = genericName;
        this.brandName = brandName;
        this.strength = strength;
        this.stripsPerBox = stripsPerBox;
        this.tabletsPerStrip = tabletsPerStrip;
        this.prescriptionOnly = prescriptionOnly;
        this.localPricePerTablet = localPricePerTablet;
    }

    public String getId() { return id; }
    public String getBarcode() { return barcode; }
    public String getGenericName() { return genericName; }
    public String getBrandName() { return brandName; }
    public String getStrength() { return strength; }
    public int getStripsPerBox() { return stripsPerBox; }
    public int getTabletsPerStrip() { return tabletsPerStrip; }
    public boolean isPrescriptionOnly() { return prescriptionOnly; }
    public BigDecimal getLocalPricePerTablet() { return localPricePerTablet; }
    public void setLocalPricePerTablet(BigDecimal localPricePerTablet) { this.localPricePerTablet = localPricePerTablet; }
}
