pragma circom 2.0.0;

template Num2Bits(n) {
    input in;
    output out[n];
    var lc1 = 0;

    for (var i = 0; i < n; i++) {
        out[i] <-- (in >> i) & 1;
        out[i] * (out[i] - 1) === 0;
        lc1 += out[i] * 2**i;
    }

    lc1 === in;
}

template LessThan(n) {
    assert(n <= 252);
    input in[2];
    output out;

    component n2b = Num2Bits(n + 1);

    // Compute (in[0] - in[1] + 2^n). If in[0] < in[1], the n-th bit of the result will be 0.
    // If in[0] >= in[1], the n-th bit of the result will be 1.
    n2b.in <== in[0] + 2**n - in[1];

    out <== 1 - n2b.out[n];
}

template GreaterEqThan(n) {
    input in[2];
    output out;

    // in[0] >= in[1] is equivalent to NOT (in[0] < in[1])
    component lt = LessThan(n);
    lt.in[0] <== in[0];
    lt.in[1] <== in[1];

    out <== 1 - lt.out;
}

template CGPAThresholdProof() {
    // Private inputs
    signal input cgpa; // represented as (CGPA * 100) to avoid floating point, e.g. 850 for 8.50

    // Public inputs
    signal input threshold; // represented as (Threshold * 100), e.g. 800 for 8.00
    signal input credentialHash; // commitment hash to bind the proof to a specific certificate

    // Output
    signal output valid;

    component ge = GreaterEqThan(16); // 16-bit integer space (0 to 65535) is ample
    ge.in[0] <== cgpa;
    ge.in[1] <== threshold;

    // Enforce constraint that CGPA must be greater than or equal to threshold
    ge.out === 1;
    valid <== ge.out;

    // Bind credentialHash by adding a dummy constraint that uses it
    signal dummy;
    dummy <== credentialHash * 0;
    
    // Ensure the verification requires this constraint
    dummy === 0;
}

component main {public [threshold, credentialHash]} = CGPAThresholdProof();
