package com.pharmasync.branch.controller;

import com.pharmasync.branch.config.BranchProperties;
import com.pharmasync.branch.repository.LocalBatchRepository;
import com.pharmasync.branch.repository.LocalMedicineRepository;
import com.pharmasync.branch.repository.OutboxOperationRepository;
import com.pharmasync.branch.service.PosService;
import com.pharmasync.branch.service.ScheduledSyncService;
import com.pharmasync.domain.model.PackUnit;
import java.time.LocalDate;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
public class PosController {

    private final BranchProperties properties;
    private final LocalMedicineRepository medicineRepository;
    private final LocalBatchRepository batchRepository;
    private final OutboxOperationRepository outboxRepository;
    private final PosService posService;
    private final ScheduledSyncService syncService;

    public PosController(
        BranchProperties properties,
        LocalMedicineRepository medicineRepository,
        LocalBatchRepository batchRepository,
        OutboxOperationRepository outboxRepository,
        PosService posService,
        ScheduledSyncService syncService
    ) {
        this.properties = properties;
        this.medicineRepository = medicineRepository;
        this.batchRepository = batchRepository;
        this.outboxRepository = outboxRepository;
        this.posService = posService;
        this.syncService = syncService;
    }

    @GetMapping("/")
    public String counter(Model model) {
        model.addAttribute("branchId", properties.branchId());
        model.addAttribute("region", properties.region());
        model.addAttribute("medicines", medicineRepository.findAll());
        model.addAttribute("batches", batchRepository.findAll());
        model.addAttribute("pendingCount", outboxRepository.countBySyncedFalse());
        model.addAttribute("outbox", outboxRepository.findTop20ByOrderByLogicalClockDesc());
        return "pos";
    }

    @PostMapping("/pos/sell")
    public String sell(
        @RequestParam String medicineId,
        @RequestParam PackUnit unit,
        @RequestParam int quantity,
        @RequestParam(required = false) String prescriberRegNo,
        @RequestParam(required = false) String patientName,
        @RequestParam(required = false) LocalDate prescriptionDate,
        RedirectAttributes redirect
    ) {
        try {
            String receiptNo = posService.completeSale(
                medicineId, unit, quantity, prescriberRegNo, patientName, prescriptionDate
            );
            redirect.addFlashAttribute("message", "Sale completed locally: " + receiptNo);
        } catch (Exception ex) {
            redirect.addFlashAttribute("error", ex.getMessage());
        }
        return "redirect:/";
    }

    @PostMapping("/pos/sync")
    public String syncNow(RedirectAttributes redirect) {
        try {
            int acked = syncService.pushPendingOutbox();
            syncService.pullHeadOfficeUpdates();
            redirect.addFlashAttribute("message", "Synced " + acked + " operation(s) with Head Office.");
        } catch (Exception ex) {
            redirect.addFlashAttribute("error", "Head Office offline: " + ex.getMessage());
        }
        return "redirect:/";
    }
}
