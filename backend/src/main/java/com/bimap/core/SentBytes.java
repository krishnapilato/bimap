package com.bimap.core;

import module java.base;
import module java.management;

import org.springframework.stereotype.Component;

@Component
public class SentBytes implements LongSupplier {

    private static final MBeanServer SERVER = ManagementFactory.getPlatformMBeanServer();

    @Override
    public long getAsLong() {
        try {
            long sent = 0;
            for (var processor : SERVER.queryNames(new ObjectName("Tomcat:type=GlobalRequestProcessor,name=*"), null)) {
                sent += (Long) SERVER.getAttribute(processor, "bytesSent");
            }
            return sent;
        } catch (JMException exception) {
            throw new IllegalStateException(exception);
        }
    }
}
